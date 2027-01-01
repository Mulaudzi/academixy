<?php
declare(strict_types=1);
require_once __DIR__.'/../services/SchoolOrganisation.php';
require_once __DIR__.'/../services/SchoolSetup.php';
require_once __DIR__.'/../services/SchoolMembership.php';
require_once __DIR__.'/../services/ApiResponse.php';
require_once __DIR__.'/../middleware/AuthMiddleware.php';

require_once __DIR__.'/../services/SchoolWork.php';
require_once __DIR__.'/../services/SchoolEmployment.php';
require_once __DIR__.'/../services/SchoolMeetings.php';
require_once __DIR__.'/../services/SchoolCommunications.php';
require_once __DIR__.'/../services/SchoolCredits.php';
require_once __DIR__.'/../services/SchoolTeaching.php';
require_once __DIR__.'/../services/SchoolFamily.php';
require_once __DIR__.'/../services/SchoolWorkReports.php';

final class SchoolOperationsController
{
    public function handle(string $method, string $path, array $data): array
    {
        header('Cache-Control: private, no-store');
        $actor=AuthMiddleware::authenticate();
        $db=getDB();
        if (!SchoolOperations::workspaceEnabled($db,(int)($actor['school_id']??0))) {
            return ApiResponse::error('School operations are not available for this school.',403);
        }
        try {
            if ($method==='POST' && $path==='marking') {
                require_once __DIR__.'/../services/SchoolMarkingAssistant.php';
                $assistant=new SchoolMarkingAssistant(new SchoolOperations($db,$actor));
                return ApiResponse::success($assistant->suggest($data));
            }
            $mutating=$method!=='GET';
            if ($mutating) {
                $db->beginTransaction();
                $lock=$db->prepare("SELECT id FROM schools WHERE id=? AND status='active' FOR UPDATE");
                $lock->execute([$actor['school_id']]);
                if (!$lock->fetchColumn()) SchoolOperations::deny();
            }
            $o=new SchoolOperations($db,$actor);
            if ($mutating) $o->requireWrite();
            if ($method==='GET' && preg_match('~^family-books/([a-z0-9]{13})$~iD',$path,$book)) {
                return (new SchoolFamily($o))->books($book[1],$data);
            }
            if ($method==='GET' && $path==='family-report') return (new SchoolFamily($o))->report($data);
            $org=new SchoolOrganisation($o);
            $result=match ($method.' '.$path) {
                'GET role-policy'=>SchoolRolePolicy::manage($o),
                'PUT role-policy'=>SchoolRolePolicy::manage($o,$data),
                'GET organisation'=>$org->overview(),
                'POST position-rule/review'=>$org->defaults($data,false),
                'PUT position-rule'=>$org->defaults($data,true),
                'PUT position'=>$org->position($data),
                'PUT rule'=>$org->rule($data),
                'GET employment'=>$org->employment(),
                'GET employment/profile'=>$org->employmentProfile($data),
                'GET employment/files'=>(new SchoolEmployment($o))->listing($data),
                'GET employment/document'=>(new SchoolEmployment($o))->download($data),
                'POST employment/document'=>(new SchoolEmployment($o))->attach($data),
                'PUT employment/document'=>(new SchoolEmployment($o))->withdraw($data),
                'GET work/evidence'=>(new SchoolWork($o))->download($data),
                'POST work/evidence'=>(new SchoolWork($o))->attach($data),
                'GET work'=>(new SchoolWork($o))->board(),
                'POST work'=>(new SchoolWork($o))->create($data),
                'PUT work'=>(new SchoolWork($o))->update($data),
                'GET report-options'=>(new SchoolWorkReports($o))->kinds(),
                'GET reports'=>(new SchoolWorkReports($o))->run($data),
                'GET family'=>(new SchoolFamily($o))->planner($data),
                'GET family-links'=>(new SchoolFamilyLinks($o))->candidates((int)($data['person']??0)),
                'POST family-links'=>(new SchoolFamilyLinks($o))->change($data),
                'GET teaching'=>(new SchoolTeaching($o))->roster($data),
                'GET meetings'=>(new SchoolMeetings($o))->calendar(),
                'POST meetings'=>(new SchoolMeetings($o))->save($data),
                'GET credits'=>(new SchoolCredits($o))->page($data),
                'POST credits'=>(new SchoolCredits($o))->handle($data),
                'GET communications'=>(new SchoolCommunications($o))->centre(),
                'POST communications'=>(new SchoolCommunications($o))->handle($data),
                'PUT sender'=>SchoolSender::save($o,$data),
                'GET setup'=>(new SchoolSetup($o))->progress(),
                'GET members'=>(new SchoolSetup($o))->directory(),
                'GET memberships'=>(new SchoolMembership($o))->directory($data),
                'PUT memberships'=>(new SchoolMembership($o))->change($data),
                'POST memberships/review'=>(new SchoolMembership($o))->profile($data,false),
                'PUT memberships/profile'=>(new SchoolMembership($o))->profile($data,true),
                'POST members/review'=>(new SchoolSetup($o))->prepare($data),
                'POST members/invite'=>(new SchoolSetup($o))->invite($data),
                'POST members/cancel'=>(new SchoolSetup($o))->cancel($data),
                default=>throw new DomainException('Unknown school operation.',404),
            };
            if ($mutating) $db->commit();
            if ($method==='POST' && $path==='members/invite') {
                $result['delivery']=SchoolInvitations::deliverCommitted($o,$result['fragment']);
            }
            return ApiResponse::success($result);
        } catch (DomainException $e) {
            if ($db->inTransaction()) $db->rollBack();
            return ApiResponse::error($e->getMessage(),$e->getCode() ?: 422);
        } catch (Throwable $e) {
            if ($db->inTransaction()) $db->rollBack();
            throw $e;
        }
    }
}
