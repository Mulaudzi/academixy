<?php
declare(strict_types=1);

require_once __DIR__.'/../middleware/AuthMiddleware.php';
require_once __DIR__.'/../middleware/RBACMiddleware.php';
require_once __DIR__.'/../services/ApiResponse.php';

final class AdmissionConversationController
{
    private const LEADERS=['owner','admin','master'];
    private PDO $db;

    public function __construct() { $this->db=getDB(); }

    public function handle(string $operation, string $application, array $input): array
    {
        header('Cache-Control: no-store');
        $actor=AuthMiddleware::authenticate();
        if (isset($actor['school_role_test']) || isset($actor['impersonated_by']) || isset($actor['impersonation'])) {
            return ApiResponse::error('Open admissions messages with your own account.',403);
        }
        $leader=in_array($actor['role'],self::LEADERS,true)
            && RBACMiddleware::hasPermission($actor['role'],'admissions.view');
        $school=(int)$actor['school_id'];
        $uid=(int)$actor['user_id'];
        $write=($actor['school_access_level']??'view')!=='view';

        $role=$actor['role'];
        $applicantUser=in_array($role,['parent','student'],true) ? $uid : 0;
        $staffUser=in_array($role,['staff','teacher'],true) ? $uid : 0;
        if ($operation==='list') return $this->list($school,$applicantUser,$staffUser,$leader);
        $column=preg_match('/^[1-9][0-9]{0,9}$/D',$application) ? 'id' : 'admission_code';
        $q=$this->db->prepare("SELECT id FROM admissions WHERE school_id=? AND $column=?");
        $q->execute([$school,$application]);
        $admission=(int)$q->fetchColumn();
        if (!$admission) return ApiResponse::error('Access denied',403);
        if (in_array($operation,['options','assign'],true)) {
            if (!$leader || !$write || !RBACMiddleware::hasPermission($actor['role'],'admissions.update')) {
                return ApiResponse::error('Only school admissions administrators can allocate a conversation.',403);
            }
            return $operation==='options' ? $this->options($admission,$school) : $this->assign($admission,$school,$input);
        }
        if ($operation==='write' && !$write) return ApiResponse::error('This school session is read-only.',403);
        $q=$this->db->prepare("SELECT aca.applicant_user_id,aca.assigned_staff_user_id
            FROM admission_conversation_access aca JOIN admissions a ON a.id=aca.admission_id AND a.school_id=aca.school_id
            WHERE aca.admission_id=? AND aca.school_id=? AND (? OR aca.applicant_user_id=? OR aca.assigned_staff_user_id=?)");
        $q->execute([$admission,$school,(int)$leader,$applicantUser,$staffUser]);
        $access=$q->fetch(PDO::FETCH_ASSOC);
        if (!$access) return ApiResponse::error('Access denied',403);
        if ($operation==='messages') {
            $q=$this->db->prepare("SELECT * FROM (SELECT m.id,m.body,m.created_at,
                CASE WHEN m.sender_user_id=? THEN 'applicant' ELSE 'school' END AS sender
                FROM admission_conversation_messages m WHERE m.admission_id=? ORDER BY m.id DESC LIMIT 100) recent ORDER BY id");
            $q->execute([(int)$access['applicant_user_id'],$admission]);
            return ApiResponse::success($q->fetchAll(PDO::FETCH_ASSOC));
        }
        $message=$input['message']??null;
        if (!is_string($message) || !mb_check_encoding($message,'UTF-8') || trim($message)==='' || mb_strlen($message)>4000) {
            return ApiResponse::error('Enter a message of up to 4,000 characters.',422);
        }
        $q=$this->db->prepare("INSERT INTO admission_conversation_messages(admission_id,sender_user_id,body)
            SELECT aca.admission_id,?,? FROM admission_conversation_access aca
            WHERE aca.admission_id=? AND aca.school_id=? AND (? OR aca.applicant_user_id=? OR aca.assigned_staff_user_id=?)");
        $q->execute([$uid,trim($message),$admission,$school,(int)$leader,$applicantUser,$staffUser]);
        if ($q->rowCount()!==1) return ApiResponse::error('Application access changed. Refresh and try again.',409);
        return ApiResponse::success(['id'=>(int)$this->db->lastInsertId()]);
    }

    private function list(int $school,int $applicantUser,int $staffUser,bool $leader): array
    {
        $q=$this->db->prepare('SELECT a.admission_code AS id,a.application_number FROM admissions a JOIN admission_conversation_access aca
            ON aca.admission_id=a.id AND aca.school_id=a.school_id
            WHERE a.school_id=? AND (? OR aca.applicant_user_id=? OR aca.assigned_staff_user_id=?)
            ORDER BY a.id DESC LIMIT 100');
        $q->execute([$school,(int)$leader,$applicantUser,$staffUser]);
        return ApiResponse::success($q->fetchAll(PDO::FETCH_ASSOC));
    }

    private function candidates(int $school,bool $staff,?int $id=null): array
    {
        $roles=$staff?"('staff','teacher')":"('parent','student')";
        $sql="SELECT DISTINCT u.id,u.first_name,u.last_name FROM users u
            JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id
            WHERE u.school_id=? AND u.status='active' AND r.role_name IN $roles";
        $bind=[$school];
        if (!$staff) $sql.=" AND u.identity_subject IS NOT NULL AND u.identity_subject<>'' AND u.identity_issuer IS NOT NULL AND u.email_verified_at IS NOT NULL";
        if ($id!==null) {$sql.=' AND u.id=?';$bind[]=$id;}
        $q=$this->db->prepare($sql.' ORDER BY u.first_name,u.last_name LIMIT 200');
        $q->execute($bind);
        return $q->fetchAll(PDO::FETCH_ASSOC);
    }

    private function options(int $admission,int $school): array
    {
        $q=$this->db->prepare('SELECT id FROM admissions WHERE id=? AND school_id=?');
        $q->execute([$admission,$school]);
        if (!$q->fetchColumn()) return ApiResponse::error('Access denied',403);
        $q=$this->db->prepare('SELECT applicant_user_id,assigned_staff_user_id FROM admission_conversation_access WHERE school_id=? AND admission_id=?');
        $q->execute([$school,$admission]);
        return ApiResponse::success(['applicants'=>$this->candidates($school,false),'staff'=>$this->candidates($school,true),'current'=>$q->fetch(PDO::FETCH_ASSOC)?:null]);
    }

    private function assign(int $admission,int $school,array $input): array
    {
        $applicant=filter_var($input['applicant_user_id']??null,FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
        $staffValue=$input['assigned_staff_user_id']??null;
        $staff=$staffValue===null?null:filter_var($staffValue,FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
        if ($applicant===false || $staff===false || $applicant===$staff || ($input['confirmed']??null)!==true
            || !$this->candidates($school,false,$applicant) || ($staff!==null && !$this->candidates($school,true,$staff))) {
            return ApiResponse::error('Confirm a verified applicant account and an eligible staff member for this school.',422);
        }
        $this->db->beginTransaction();
        try {
            $q=$this->db->prepare('SELECT id FROM admissions WHERE id=? AND school_id=? FOR UPDATE');
            $q->execute([$admission,$school]);
            if (!$q->fetchColumn()) return ApiResponse::error('Access denied',403);
            $q=$this->db->prepare('SELECT applicant_user_id FROM admission_conversation_access WHERE school_id=? AND admission_id=? FOR UPDATE');
            $q->execute([$school,$admission]);
            $existing=$q->fetchColumn();
            if ($existing!==false && (int)$existing!==$applicant) {
                return ApiResponse::error('The applicant is already assigned. Existing conversations cannot be reassigned to a different applicant.',409);
            }
            $q=$this->db->prepare('INSERT INTO admission_conversation_access(admission_id,school_id,applicant_user_id,assigned_staff_user_id)
                VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE assigned_staff_user_id=VALUES(assigned_staff_user_id)');
            $q->execute([$admission,$school,$applicant,$staff]);
            $this->db->commit();
            return ApiResponse::success(['assigned'=>true]);
        } finally {
            if ($this->db->inTransaction()) $this->db->rollBack();
        }
    }
}

