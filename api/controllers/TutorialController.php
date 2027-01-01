<?php
require_once __DIR__.'/../middleware/AuthMiddleware.php';
require_once __DIR__.'/../services/ApiResponse.php';

final class TutorialController {
    private const KEYS=[
        'getting-started','student-quick-start','admissions','attendance','grades',
        'people-import','school-branding','user-management','communications','library',
        'people-directory','academic-setup','assignment-workflow','family-guide','publish-opportunities',
        'school-events','transport-workflow','driver-guide','wellbeing-records','reporting','message-drafts',
        'roles-security','tasks-and-notices','student-day','alumni-directory',
        'guardian-requests','review-guardian-requests','school-audit','school-billing',
        'setup-checklist','staff-invite','reporting-lines','employment-records','work-requests','meeting-planner',
        'school-composer','school-credits','learner-downloads','work-reports','family-planner','class-books','teacher-marking','work-documents'
    ];

    public function progress(): array {
        $actor=AuthMiddleware::authenticate();$db=getDB();
        $q=$db->prepare("SELECT t.title AS tutorial_key,p.current_step,p.is_completed,p.completed_at,p.skipped_at,p.updated_at FROM user_tutorial_progress p JOIN onboarding_tutorials t ON t.id=p.tutorial_id WHERE p.user_id=? AND p.school_id=?");
        $q->execute([$actor['user_id'],$actor['school_id']]);$rows=[];
        foreach($q->fetchAll(PDO::FETCH_ASSOC) as $row)if(in_array($row['tutorial_key'],self::KEYS,true))$rows[$row['tutorial_key']]=[
            'step'=>(int)$row['current_step'],'status'=>$row['is_completed']?'completed':($row['skipped_at']?'skipped':'active'),
            'updated_at'=>$row['updated_at']??$row['completed_at']??$row['skipped_at']
        ];
        return ApiResponse::success(['tutorials'=>$rows]);
    }

    public function save(array $data): array {
        $actor=AuthMiddleware::authenticate();$key=is_string($data['tutorial_key']??null)?$data['tutorial_key']:'';
        $step=filter_var($data['step']??null,FILTER_VALIDATE_INT,['options'=>['min_range'=>0,'max_range'=>100]]);
        $status=$data['status']??'active';
        if(!in_array($key,self::KEYS,true)||$step===false||!in_array($status,['active','completed','skipped'],true))return ApiResponse::error('Invalid tutorial progress',422);
        $db=getDB();$db->beginTransaction();
        try{
            $lock=$db->prepare('SELECT id FROM schools WHERE id=? FOR UPDATE');$lock->execute([$actor['school_id']]);if(!$lock->fetchColumn())throw new RuntimeException('Active school not found');
            $q=$db->prepare('SELECT id FROM onboarding_tutorials WHERE school_id=? AND title=? ORDER BY id ASC LIMIT 1 FOR UPDATE');$q->execute([$actor['school_id'],$key]);$tutorialId=$q->fetchColumn();
            if(!$tutorialId){$db->prepare("INSERT INTO onboarding_tutorials(school_id,tutorial_type,title,description,is_active,display_order,created_by) VALUES(?,'feature_walkthrough',?,'Academixy managed tutorial progress',1,0,?)")->execute([$actor['school_id'],$key,$actor['user_id']]);$tutorialId=(int)$db->lastInsertId();}
            if($status==='active'){$placeholders=implode(',',array_fill(0,count(self::KEYS),'?'));$skip=$db->prepare("UPDATE user_tutorial_progress p JOIN onboarding_tutorials t ON t.id=p.tutorial_id SET p.skipped_at=NOW() WHERE p.user_id=? AND p.school_id=? AND p.is_completed=0 AND p.skipped_at IS NULL AND t.title IN ($placeholders) AND t.title<>?");$skip->execute([$actor['user_id'],$actor['school_id'],...self::KEYS,$key]);}
            $completed=$status==='completed'?1:0;$completedAt=$completed?date('Y-m-d H:i:s'):null;$skippedAt=$status==='skipped'?date('Y-m-d H:i:s'):null;
            $db->prepare('INSERT INTO user_tutorial_progress(user_id,school_id,tutorial_id,current_step,is_completed,completed_at,skipped_at) VALUES(?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE school_id=VALUES(school_id),current_step=VALUES(current_step),is_completed=VALUES(is_completed),completed_at=VALUES(completed_at),skipped_at=VALUES(skipped_at)')->execute([$actor['user_id'],$actor['school_id'],$tutorialId,$step,$completed,$completedAt,$skippedAt]);
            $db->commit();return ApiResponse::success(['tutorial_key'=>$key,'step'=>$step,'status'=>$status],'Tutorial progress saved');
        }catch(Throwable $error){if($db->inTransaction())$db->rollBack();throw $error;}
    }
}
