<?php
declare(strict_types=1);

require_once __DIR__.'/SchoolAuthorityInspection.php';

final class SchoolAuthorityConsent
{
    public const POLICY = 'qr-grant-v1';
    private const CONSENT_OPERATIONS = ['qr:school:create','qr:school:read'];

    public static function status(): array
    {
        header('Cache-Control: no-store, private');
        try {
            $session = AuthMiddleware::authenticate();
            return ApiResponse::success(self::statusFor(getDB(), $session,
                getenv('SCHOOL_AUTHORITY_QR_ENABLED') === 'true' && getenv('SCHOOL_AUTHORITY_QR_CONSENT_ENABLED') === 'true'));
        } catch (DomainException $error) {
            return ApiResponse::error($error->getMessage(), $error->getCode());
        } catch (Throwable) {
            return ApiResponse::error('School QR status is unavailable.', 503);
        }
    }

    public static function statusFor(PDO $db, array $session, bool $enabled): array
    {
        $school = (int)($session['school_id'] ?? 0);
        $actor = (int)($session['user_id'] ?? 0);
        $query = $db->prepare("SELECT s.name, s.school_code, u.school_id AS primary_school_id,
            u.identity_issuer, u.identity_subject, u.session_version FROM schools s JOIN users u ON u.id=?
            WHERE s.id=? AND s.status='active' AND u.status='active'");
        $query->execute([$actor,$school]);
        $context = $query->fetch(PDO::FETCH_ASSOC);
        if (!$context || (int)$context['session_version'] !== (int)($session['session_version'] ?? -1)
            || !preg_match('/\A[A-Za-z0-9]{13}\z/', (string)$context['school_code'])
            || !SchoolAuthorityInspection::currentRole($db, $context + ['actor_id'=>$actor,'school_id'=>$school], false)) {
            throw new DomainException('Current school owner or administrator authority required',403);
        }
        $proof = $session['central_login'] ?? null;
        $now = time();
        $fresh = is_array($proof) && ($proof['issuer']??null) === SchoolAuthorityInspection::issuer()
            && ($proof['issuer']??null) === $context['identity_issuer']
            && is_string($proof['sub']??null) && $proof['sub'] !== '' && $proof['sub'] === $context['identity_subject']
            && is_int($proof['at']??null) && $proof['at'] <= $now && $proof['at'] > $now-300;
        $grant = null;
        if ($enabled) {
            $current = $db->prepare("SELECT grant_id, version FROM school_authority_grants
                WHERE school_id=? AND school_code=? AND workload_id='ieosuia-qr' AND service_client_id=?
                AND revoked_at IS NULL AND expires_at>UTC_TIMESTAMP() ORDER BY version DESC LIMIT 1");
            $current->execute([$school,'school_'.$context['school_code'],(string)getenv('SCHOOL_AUTHORITY_QR_SERVICE_CLIENT_ID')]);
            $row = $current->fetch(PDO::FETCH_ASSOC);
            if ($row) $grant = ['id'=>$row['grant_id'],'version'=>(int)$row['version']];
        }
        return ['school_name'=>$context['name'],'school_code'=>$context['school_code'],
            'consent_available'=>$enabled,
            'fresh_sign_in'=>$fresh,'policy'=>self::POLICY,
            'operations'=>self::CONSENT_OPERATIONS,'active_grant'=>$grant];
    }

    public static function handle(): array
    {
        header('Cache-Control: no-store');
        if (getenv('SCHOOL_AUTHORITY_QR_CONSENT_ENABLED') !== 'true' || getenv('SCHOOL_AUTHORITY_QR_ENABLED') !== 'true') {
            return ApiResponse::error('QR grant management is unavailable', 503);
        }
        $session = AuthMiddleware::authenticate();
        $raw = $GLOBALS['REQUEST_BODY'] ?? '';
        $input = strlen($raw) <= 4096 ? json_decode($raw, true, 8) : null;
        if (!is_array($input) || array_is_list($input)) return ApiResponse::error('Expected a grant command object', 422);
        try {
            return ApiResponse::success(self::execute(getDB(), $session, $_SERVER['HTTP_IDEMPOTENCY_KEY'] ?? '',
                $input, (string) getenv('SCHOOL_AUTHORITY_QR_SERVICE_CLIENT_ID')));
        } catch (DomainException $error) {
            return ApiResponse::error($error->getMessage(), $error->getCode());
        } catch (Throwable) {
            error_log('QR school grant command unavailable');
            return ApiResponse::error('QR grant command unavailable. Retry with the same idempotency key.', 503);
        }
    }

    public static function execute(PDO $db, array $session, string $key, array $input, string $client): array
    {
        $command = $input['command'] ?? null;
        $prior = $input['grant_id'] ?? null;
        $priorVersion = $input['grant_version'] ?? null;
        $operations = $input['operations'] ?? [];
        $proof = $session['central_login'] ?? null;
        $now = time();
        if (!is_array($proof) || ($proof['issuer'] ?? null) !== SchoolAuthorityInspection::issuer()
            || !is_string($proof['sub'] ?? null) || $proof['sub'] === '' || !is_int($proof['at'] ?? null)
            || $proof['at'] > $now || $proof['at'] <= $now - 300) {
            throw new DomainException('Fresh IEOSUIA sign-in required', 403);
        }
        if (!preg_match('/\A[A-Za-z0-9._:-]{16,100}\z/', $key) || !in_array($command, ['issue','rotate','revoke'], true)
            || ($command !== 'issue' && (!is_string($prior) || !preg_match('/\A[a-f0-9]{32}\z/', $prior)
                || !is_int($priorVersion) || $priorVersion < 1 || $priorVersion >= 4294967295))
            || ($command === 'issue' && ($prior !== null || $priorVersion !== null)) || !is_array($operations) || !array_is_list($operations)
            || ($command === 'revoke' ? $operations !== [] : (($input['consent'] ?? null) !== true
                || ($input['policy'] ?? null) !== self::POLICY || $operations === [] || count($operations) > 3))) {
            throw new DomainException('Invalid grant command or consent', 422);
        }
        foreach ($operations as $operation) {
            if (!in_array($operation, self::CONSENT_OPERATIONS, true)) {
                throw new DomainException('Unsupported grant operation', 422);
            }
        }
        if (count(array_unique($operations)) !== count($operations)) throw new DomainException('Duplicate grant operation', 422);
        sort($operations);
        if (!preg_match('/\A[A-Za-z0-9._:-]{1,120}\z/', $client)) throw new DomainException('QR client unavailable', 503);
        $school = (int) ($session['school_id'] ?? 0);
        $actor = (int) ($session['user_id'] ?? 0);
        $fingerprint = hash('sha256', json_encode([$command,$prior,$priorVersion,$operations,$client,$proof['sub'],self::POLICY], JSON_THROW_ON_ERROR));
        $db->beginTransaction();
        try {
            $subject = $db->prepare("SELECT s.school_code, u.school_id AS primary_school_id, u.session_version
                FROM schools s JOIN users u ON u.id=? WHERE s.id=? AND s.status='active' AND u.status='active'
                AND BINARY u.identity_issuer=? AND BINARY u.identity_subject=? FOR UPDATE");
            $subject->execute([$actor,$school,$proof['issuer'],$proof['sub']]);
            $authority = $subject->fetch(PDO::FETCH_ASSOC);
            if (!$authority || (int)$authority['session_version'] !== (int) ($session['session_version'] ?? -1)
                || !preg_match('/\A[A-Za-z0-9]{13}\z/', (string)$authority['school_code'])
                || !($role = SchoolAuthorityInspection::currentRole($db, $authority + ['actor_id'=>$actor,'school_id'=>$school]))) {
                throw new DomainException('Current school owner or administrator authority required', 403);
            }
            $receipt = $db->prepare('SELECT fingerprint,result_json FROM school_authority_commands
                WHERE school_id=? AND actor_id=? AND request_key=? FOR UPDATE');
            $receipt->execute([$school,$actor,$key]);
            if ($old = $receipt->fetch(PDO::FETCH_ASSOC)) {
                if (!hash_equals($old['fingerprint'], $fingerprint)) throw new DomainException('Idempotency key already used', 409);
                $result = json_decode($old['result_json'], true, 8, JSON_THROW_ON_ERROR);
                $db->commit();
                return $result + ['replayed'=>true];
            }
            $version = 1;
            if ($prior !== null) {
                $lookup = $db->prepare("SELECT version,operation,revoked_at,expires_at,consented_at,consent_reference,actor_sub,consented_by_role
                    FROM school_authority_grants
                    WHERE workload_id='ieosuia-qr' AND school_id=? AND service_client_id=? AND grant_id=?
                    ORDER BY version DESC FOR UPDATE");
                $lookup->execute([$school,$client,$prior]);
                $rows = $lookup->fetchAll(PDO::FETCH_ASSOC);
                if (!$rows) throw new DomainException('Grant not found for this school', 404);
                $version = (int)$rows[0]['version'];
                if ($version !== $priorVersion) throw new DomainException('Grant version changed', 409);
                $rows = array_values(array_filter($rows, static fn(array $row): bool => (int)$row['version'] === $version));
                if ($command === 'rotate' && !array_filter($rows, static fn(array $row): bool => $row['revoked_at'] === null
                    && $row['expires_at'] > gmdate('Y-m-d H:i:s'))) {
                    throw new DomainException('Grant is no longer active. Issue fresh consent.', 409);
                }
                $revoke = $db->prepare("UPDATE school_authority_grants SET revoked_at=UTC_TIMESTAMP()
                    WHERE workload_id='ieosuia-qr' AND school_id=? AND service_client_id=? AND grant_id=? AND version=? AND revoked_at IS NULL");
                $revoke->execute([$school,$client,$prior,$version]);
            }
            $schoolCode = 'school_'.$authority['school_code'];
            $result = ['command'=>$command,'school_code'=>$schoolCode,'grant_id'=>$prior,'grant_version'=>$version,'status'=>'revoked',
                'service_client_id'=>$client,'operations'=>$prior === null ? [] : array_column($rows, 'operation')];
            if ($command === 'revoke') {
                $original = $rows[0];
                $result += ['consent_reference'=>$original['consent_reference'], 'consented_by_sub'=>$original['actor_sub'],
                    'consented_by_role'=>$original['consented_by_role'],
                    'consented_at'=>str_replace(' ', 'T', $original['consented_at']).'Z',
                    'expires_at'=>str_replace(' ', 'T', $original['expires_at']).'Z'];
            }
            if ($command !== 'revoke') {
                $active = $db->prepare("SELECT 1 FROM school_authority_grants WHERE workload_id='ieosuia-qr'
                    AND school_id=? AND service_client_id=? AND revoked_at IS NULL AND expires_at>UTC_TIMESTAMP() LIMIT 1 FOR UPDATE");
                $active->execute([$school,$client]);
                if ($active->fetchColumn()) throw new DomainException('This school already has an active QR grant', 409);
                $grantId = $prior ?? bin2hex(random_bytes(16));
                if ($command === 'rotate') ++$version;
                $issued = gmdate('Y-m-d H:i:s', $now);
                $expires = gmdate('Y-m-d H:i:s', $now+86400);
                $insert = $db->prepare("INSERT INTO school_authority_grants
                    (workload_id,grant_id,operation,service_client_id,school_id,school_code,actor_id,actor_sub,version,
                    consent_reference,consented_at,expires_at,consented_by_role)
                    VALUES ('ieosuia-qr',?,?,?,?,?,?,?,?,?,?,?,?)");
                foreach ($operations as $operation) {
                    $insert->execute([$grantId,$operation,$client,$school,$schoolCode,$actor,$proof['sub'],$version,$grantId.':'.$version,$issued,$expires,$role]);
                }
                $result = ['command'=>$command,'school_code'=>$schoolCode,'grant_id'=>$grantId,'grant_version'=>$version,'status'=>'active',
                    'previous_grant_version'=>$priorVersion,'consent_reference'=>$grantId.':'.$version,
                    'consented_by_sub'=>$proof['sub'],'consented_by_role'=>$role,'service_client_id'=>$client,
                    'operations'=>$operations,'policy'=>self::POLICY,'consented_at'=>gmdate('Y-m-d\TH:i:s\Z',$now),
                    'expires_at'=>gmdate('Y-m-d\TH:i:s\Z',$now+86400)];
            }
            if (in_array($result['consented_by_role'], ['owner','admin'], true)) {
                $body = [
                    'action'=>$command, 'grant_id'=>$result['grant_id'], 'grant_version'=>$result['grant_version'],
                    'operations'=>$result['operations'], 'consent_reference'=>$result['consent_reference'],
                    'actor'=>['issuer'=>SchoolAuthorityInspection::issuer(),'account_type'=>'customer',
                        'sub'=>$result['consented_by_sub'],'role'=>$result['consented_by_role']],
                    'consented_at'=>$result['consented_at'],'expires_at'=>$result['expires_at'],
                ];
                if ($command === 'rotate') $body['previous_grant_version'] = $priorVersion;
                $result['qr_registry'] = [
                    'path'=>'/api/v1/schools/'.$schoolCode.'/grants',
                    'idempotency_key'=>hash('sha256', json_encode([$schoolCode,$client,$body], JSON_THROW_ON_ERROR)),
                    'body'=>$body,
                ];
            }
            $save = $db->prepare('INSERT INTO school_authority_commands VALUES (?,?,?,?,?,CURRENT_TIMESTAMP)');
            $save->execute([$school,$actor,$key,$fingerprint,json_encode($result, JSON_THROW_ON_ERROR)]);
            $db->commit();
            return $result + ['replayed'=>false];
        } catch (Throwable $error) {
            if ($db->inTransaction()) $db->rollBack();
            throw $error;
        }
    }
}
