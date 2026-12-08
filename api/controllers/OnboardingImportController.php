<?php
declare(strict_types=1);

require_once __DIR__.'/../middleware/RBACMiddleware.php';
require_once __DIR__.'/../services/onboarding/RosterImport.php';
require_once __DIR__.'/../services/onboarding/RosterParser.php';

final class OnboardingImportController
{
    private const PATH = '/v1/onboarding/import';

    public static function respond(string $method,string $uri): void
    {
        header('Cache-Control: no-store');
        try {
            if (getenv('ROSTER_IMPORT_ENABLED') !== '1') throw new DomainException('School roster imports are unavailable.',404);
            $environment = getenv('APP_ENV');
            if ($environment !== 'local' && (($_SERVER['SSL_PROTOCOL'] ?? '') !== 'TLSv1.3'
                || !in_array(getenv('ROSTER_IMPORT_REGION'),['af-south-1','southafricanorth','southafricawest'],true))) {
                throw new DomainException('The secure roster import environment is unavailable.',503);
            }

            $actor = RBACMiddleware::requireSchoolPermission('settings.update',true);
            if (isset($actor['school_role_test']) || !in_array($actor['role'],['owner','master','admin'],true)) {
                throw new DomainException('Current school leadership access is required.',403);
            }
            foreach (['students.create','students.update','parents.create','parents.update','classes.create','classes.update'] as $permission) {
                RBACMiddleware::requireSchoolPermission($permission,true);
            }
            $service = new RosterImport(getDB(),RosterVault::fromEnvironment(),(int)$actor['school_id'],(int)$actor['user_id']);
            $result = match ($method.' '.$uri) {
                'GET '.self::PATH.'/agreement' => $service->agreement(),
                'POST '.self::PATH.'/agreement' => $service->accept(self::json(),(string)($_SERVER['REMOTE_ADDR'] ?? '')),
                'POST '.self::PATH => self::upload($service),
                'POST '.self::PATH.'/commit' => self::commit($service),
                default => throw new DomainException('Roster import route not found.',404),
            };
            echo json_encode(['success'=>true,'data'=>$result],JSON_THROW_ON_ERROR);
        } catch (DomainException $error) {
            http_response_code(in_array($error->getCode(),[403,404,409,413,415,422,503],true) ? $error->getCode() : 422);
            echo json_encode(['success'=>false,'message'=>$error->getMessage()],JSON_THROW_ON_ERROR);
        } catch (Throwable) {
            http_response_code(503);
            echo json_encode(['success'=>false,'message'=>'The school roster import could not be completed.'],JSON_THROW_ON_ERROR);
        }
    }

    private static function upload(RosterImport $service): array
    {
        // Authorize against current school membership and DPA before opening php://input.
        $acceptance = $service->requireAcceptance();
        $format = $_GET['format'] ?? null;
        $year = $_GET['year'] ?? null;
        if (!in_array($format,['zip','mdb','xml','csv','xlsx'],true)
            || ($_SERVER['CONTENT_TYPE'] ?? '') !== 'application/octet-stream') {
            throw new DomainException('Upload a supported roster file as application/octet-stream.',415);
        }
        if (!is_string($year) || !preg_match('/^20[0-9]{2}$/D',$year)
            || (int)$year < (int)date('Y') - 2 || (int)$year > (int)date('Y') + 1) {
            throw new DomainException('Select a current or recent academic year.',422);
        }
        if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > RosterScratch::LIMIT) {
            throw new DomainException('The roster file exceeds 12 MB.',413);
        }
        $mappingRaw = $_SERVER['HTTP_X_ROSTER_MAPPING'] ?? '{}';
        $mapping = strlen($mappingRaw) < 4096 ? json_decode($mappingRaw,true,8) : null;
        if (!is_array($mapping)) throw new DomainException('Invalid column mapping.',422);
        $scratch = RosterScratch::fromEnvironment();
        $input = fopen('php://input','rb');
        if (!$input) throw new RuntimeException('Upload stream unavailable.');
        try {
            $parsed = $scratch->withFile($input,static function($path) use ($scratch,$format,$mapping) {
                if (getenv('APP_ENV') === 'local' && !getenv('ROSTER_IMPORT_PARSER_WORKER')) {
                    return (new RosterParser($scratch))->parse($path,$format,$mapping);
                }
                $workerEnv = [];
                foreach (['APP_ENV','ROSTER_IMPORT_TMP_DIR','ROSTER_IMPORT_MDB_WORKER',
                    'ROSTER_IMPORT_MDB_WORKER_SHA256','ROSTER_IMPORT_LURITS_XSD'] as $key) {
                    $workerEnv[$key] = (string)getenv($key);
                }
                $result = RosterWorker::execute('ROSTER_IMPORT_PARSER_WORKER',[$path,$format,json_encode($mapping,JSON_THROW_ON_ERROR)],
                    $workerEnv,30,'The isolated roster parser is unavailable.','The isolated roster parser could not read this file.');
                if (isset($result['parsed']) && is_array($result['parsed'])) return $result['parsed'];
                if (isset($result['error'],$result['code']) && is_string($result['error'])
                    && in_array($result['code'],[413,415,422,503],true)) {
                    throw new DomainException($result['error'],$result['code']);
                }
                throw new RuntimeException('Invalid roster worker response.');
            });
        } catch (DomainException $error) {
            $service->audit('import.rejected',0);
            throw $error;
        } finally {
            fclose($input);
        }
        if (($parsed['mapping_required'] ?? false) === true) {
            $service->audit('import.mapping_required',0);
            return $parsed;
        }
        return $service->preview($parsed,(int)$year,$acceptance);
    }

    private static function commit(RosterImport $service): array
    {
        $ticket = self::json()['ticket'] ?? null;
        if (!is_string($ticket)) throw new DomainException('A roster preview ticket is required.',422);
        return $service->commit($ticket);
    }

    private static function json(): array
    {
        $body = file_get_contents('php://input',false,null,0,4097);
        $data = $body && strlen($body) <= 4096 ? json_decode($body,true,8) : null;
        if (!is_array($data)) throw new DomainException('Invalid roster request.',422);
        return $data;
    }
}
