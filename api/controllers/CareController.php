<?php
declare(strict_types=1);
require_once __DIR__.'/../services/IntegrationCipher.php';
require_once __DIR__.'/../services/CampusReadScope.php';

final class CareController
{
    public static function log(PDO $db,array $actor,int $student,string $event):void
    {
        if (!str_starts_with($event,'share.') && !HealthPilot::enabled((int)$actor['school_id'])) return;
        $db->prepare('INSERT INTO care_events(school_id,student_id,actor_id,action,occurred_at) VALUES (?,?,?,?,UTC_TIMESTAMP())')
            ->execute([$actor['school_id'],$student,$actor['user_id'],$event]);
    }

    public static function handle(string $method,array $input,bool $sharingOnly=false):array
    {
        header('Cache-Control: no-store');
        $a=AuthMiddleware::authenticate();
        $db=getDB();
        $school=(int)$a['school_id'];
        // This narrow consent route must never fall through to care reads or writes.
        if ($sharingOnly && ($a['role']!=='student' || ($method==='POST' && ($input['action']??null)!=='share'))) {
            return ApiResponse::error('Student consent only.',403);
        }
        if (!$sharingOnly && !HealthPilot::enabled($school)) return ApiResponse::error('Health pilot unavailable for this school.',403);
        $user=(int)$a['user_id'];
        $role=$a['role'];
        $write=$method==='POST';
        $query=static function(string $sql,array $params=[])use($db){
            $q=$db->prepare($sql);
            $q->execute($params);
            return $q->fetchAll(PDO::FETCH_ASSOC);
        };
        try {
            $db->beginTransaction();
            $authority=AuthMiddleware::actorSchoolAuthority($a,$write);
            if (!$authority || $authority['role']!==$role || ($write && $authority['access_level']==='view'))
                throw new DomainException('School access denied',403);
            $nurse=$role==='staff' && $query("SELECT 1 FROM care_nurses n JOIN staff t ON t.school_id=n.school_id AND t.user_id=n.user_id
                WHERE n.school_id=? AND n.user_id=? AND t.status='active'",[$school,$user]);
            $admin=$role==='admin';
            $indicators=!$sharingOnly&&!$write&&($input['indicators']??'')==='1'&&in_array($role,['teacher','driver','admin'],true);
            $critical=$indicators||in_array($role,['teacher','driver'],true);
            $criticalIds=[];
            if ($admin || $nurse) [$scope,$bind]=['1=1',[]];
            elseif (CampusReadScope::isFamily($a)) [$scope,$bind]=CampusReadScope::learner($a,'scope_student.id=s.id',true);
            elseif ($role==='teacher') {
                $scope="EXISTS(SELECT 1 FROM teachers t JOIN classes c ON c.school_id=t.school_id AND c.status='active'
                    LEFT JOIN teacher_classes tc ON tc.class_id=c.id AND tc.teacher_id=t.id
                    WHERE t.school_id=s.school_id AND c.id=s.class_id AND t.user_id=? AND t.status='active'
                    AND (c.class_teacher_id=t.id OR tc.class_id IS NOT NULL))";
                $bind=[$user];
            } elseif ($role==='driver') {
                $scope="EXISTS(SELECT 1 FROM drivers d JOIN transport_vehicles v ON v.id=d.vehicle_id AND v.school_id=d.school_id AND v.status='active'
                    JOIN transport_routes r ON r.id=v.route_id AND r.school_id=d.school_id AND r.status='active'
                    JOIN transport_assignments ta ON ta.route_id=r.id AND ta.vehicle_id=v.id AND ta.status='active'
                    WHERE d.school_id=s.school_id AND d.user_id=? AND d.employment_status='active' AND ta.student_id=s.id
                    AND (ta.start_date IS NULL OR ta.start_date<=CURRENT_DATE) AND (ta.end_date IS NULL OR ta.end_date>=CURRENT_DATE))";
                $bind=[$user];
            } else throw new DomainException('Health access denied',403);
            $learners=$query("SELECT s.id,CONCAT(s.first_name,' ',s.last_name) AS name FROM students s
                WHERE s.school_id=? AND s.status='active' AND $scope ORDER BY s.last_name,s.id".($write?' FOR UPDATE':''),[$school,...$bind]);
            $links=$role==='student'?$query("SELECT s.id AS student_id,p.user_id AS parent_id,CONCAT(p.first_name,' ',p.last_name) AS name,COALESCE(g.granted,0) AS granted
                FROM students s JOIN schools h ON h.id=s.school_id JOIN student_parents sp ON sp.student_id=s.id
                JOIN parents p ON p.school_id=s.school_id AND p.id=sp.parent_id AND p.status='active' AND p.user_id IS NOT NULL
                LEFT JOIN learner_sharing g ON g.school_id=s.school_id AND g.student_id=s.id AND g.student_user=s.user_id AND g.parent_user=p.user_id
                WHERE s.user_id=? AND s.school_id=? AND s.status='active' AND h.school_type IN ('university','college')
                AND (s.date_of_birth IS NULL OR s.date_of_birth<=DATE_SUB(CURRENT_DATE,INTERVAL 18 YEAR))".($write?' FOR UPDATE':''),[$user,$school]):[];
            if ($sharingOnly && !$write) {
                $db->commit();
                return ApiResponse::success(['links'=>$links,'editable'=>$authority['access_level']!=='view',
                    'staff'=>[],'alerts'=>[],'learners'=>[]]);
            }
            $staff=$admin?$query("SELECT t.user_id,CONCAT(t.first_name,' ',t.last_name) AS name,n.user_id IS NOT NULL AS granted
                FROM staff t LEFT JOIN care_nurses n ON n.user_id=t.user_id AND n.school_id=t.school_id
                WHERE t.school_id=? AND t.status='active' AND t.user_id IS NOT NULL",[$school]):[];
            $id=(int)($input['learner']??0);
            $action=$input['action']??'';
            $result=['learners'=>$critical?[]:$learners,'links'=>$links,'staff'=>$staff,'alerts'=>[],
                'editable'=>!$critical && $authority['access_level']!=='view'];
            if ($write && $action==='nurse' && $admin) {
                $target=(int)($input['target']??0);
                if (!in_array($target,array_map('intval',array_column($staff,'user_id')),true)) throw new DomainException('Staff member unavailable',404);
                $grant=($input['grant']??false)===true;
                $db->prepare($grant?'INSERT IGNORE INTO care_nurses(school_id,user_id) VALUES (?,?)':'DELETE FROM care_nurses WHERE school_id=? AND user_id=?')->execute([$school,$target]);
                self::log($db,$a,0,($grant?'nurse.grant.':'nurse.revoke.').$target);
            } elseif ($write && $action==='share' && $role==='student') {
                $target=(int)($input['target']??0);
                if (!is_bool($input['grant']??null)) throw new DomainException('Choose whether to share.',422);
                if (!array_filter($links,fn($l)=>(int)$l['student_id']===$id && (int)$l['parent_id']===$target)) throw new DomainException('Access denied',403);
                $grant=($input['grant']??false)===true;
                $db->prepare('INSERT INTO learner_sharing VALUES (?,?,?,?,?,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE granted=VALUES(granted),updated_at=UTC_TIMESTAMP()')
                    ->execute([$school,$id,$user,$target,(int)$grant]);
                self::log($db,$a,$id,($grant?'share.grant.':'share.revoke.').$target);
            } elseif ($critical || $id || $write) {
                if ($write && ($critical || $action!=='save')) throw new DomainException('Editing unavailable',403);
                if (($id || $write) && !in_array($id,array_map('intval',array_column($learners,'id')),true)) throw new DomainException('Access denied',403);
                $key=(string)getenv('ACADEMIXY_HEALTH_KEY');
                if (!preg_match('/^[a-f0-9]{64}$/iD',$key)) throw new DomainException('Secure health storage has not been configured.',503);
                $cipher=new IntegrationCipher($key);
                $rows=$query("SELECT c.* FROM learner_care c JOIN students s ON s.id=c.student_id AND c.school_id=s.school_id
                    WHERE c.school_id=? AND s.status='active' AND $scope AND (?=0 OR s.id=?)
                    AND c.revision=(SELECT MAX(v.revision) FROM learner_care v WHERE v.school_id=c.school_id AND v.student_id=c.student_id)",[$school,...$bind,$id,$id]);
                if ($write) {
                    $revision=(int)($rows[0]['revision']??0);
                    if (($input['revision']??null)!==$revision) throw new DomainException('Refresh the latest version before saving.',409);
                    if (($input['consent']??false)!==true) throw new DomainException('Consent is required.',422);
                    $data=[];
                    foreach (['allergy','severity','actionPlan','conditions','medicine','doctor','medicalAid','emergencyContacts','diet','notes'] as $field) {
                        $v=$input['profile'][$field]??'';
                        if (!is_string($v) || mb_strlen($v)>2000) throw new DomainException('Use up to 2000 characters per field.',422);
                        $data[$field]=trim($v);
                    }
                    if (!in_array($data['severity'],['','mild','moderate','severe'],true) ||
                        ($data['severity']==='severe' && ($data['allergy']==='' || $data['actionPlan']==='')))
                        throw new DomainException('Describe the severe allergy and action plan.',422);
                    ++$revision;
                    $body=$cipher->encrypt(json_encode($data,JSON_THROW_ON_ERROR),"care/$school/$id/$revision");
                    $db->prepare('INSERT INTO learner_care VALUES (?,?,?,?,?,UTC_TIMESTAMP())')->execute([$school,$id,$revision,$body,$user]);
                    self::log($db,$a,$id,'profile.consent.save');
                } else {
                    $names=array_column($learners,'name','id');
                    foreach ($rows as $r) {
                        $sid=(int)$r['student_id'];
                        $rev=(int)$r['revision'];
                        $profile=json_decode($cipher->decrypt($r['payload'],"care/$school/$sid/$rev"),true,32,JSON_THROW_ON_ERROR);
                        if ($critical) {
                            if ($profile['severity']!=='severe') continue;
                            if ($indicators) $criticalIds[]=$sid;
                            else $result['alerts'][]=['name'=>$names[$sid],'allergy'=>$profile['allergy'],'actionPlan'=>$profile['actionPlan']];
                        } else $result+=['profile'=>$profile,'revision'=>$rev,'updated'=>$r['consent_at']];
                        self::log($db,$a,$sid,$critical?'alert.view':'profile.view');
                    }
                }
            }
            $db->commit();
            if($indicators)return ApiResponse::success(['critical_ids'=>$criticalIds]);
            return ApiResponse::success($write?['saved'=>true]:$result);
        } catch(Throwable $e) {
            if ($db->inTransaction()) $db->rollBack();
            if ($e instanceof DomainException) return ApiResponse::error($e->getMessage(),$e->getCode());
            throw $e;
        }
    }
}
