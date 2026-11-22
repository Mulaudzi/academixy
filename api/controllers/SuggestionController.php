<?php
require_once __DIR__.'/../config/db.php';
require_once __DIR__.'/../middleware/RBACMiddleware.php';
require_once __DIR__.'/../services/ApiResponse.php';

class SuggestionController {
    private const FIELDS=['title','description','eligibility','notes','remarks','subject','content'];
    private const RESOURCE_FIELDS=['tasks'=>['title','description'],'events'=>['title','description'],'opportunities'=>['title','description','eligibility'],'assignments'=>['title','description'],'message-template'=>['subject','content'],'campaign'=>['subject','content'],'subjects'=>['description'],'transportroutes'=>['description']];
    public function suggest(array $data): array {
        $actor=RBACMiddleware::requirePermission('assist.suggest');$field=(string)($data['field']??'');$resource=preg_replace('/[^a-z_-]/','',(string)($data['resource']??''));
        if(!in_array($field,self::FIELDS,true))return ApiResponse::error('Suggestions are not available for this field',422);
        if(!in_array($field,self::RESOURCE_FIELDS[$resource]??[],true))return ApiResponse::error('Suggestions are not available for this workflow field',422);
        $draft=$data['draft']??[];if(!is_array($draft)||count($draft)>50)return ApiResponse::error('Invalid suggestion context',422);
        $context=[];foreach($draft as $key=>$value)if(is_string($key)&&is_scalar($value)&&in_array($key,['title','category','type','status','grade','subject','description'],true))$context[$key]=mb_substr(trim((string)$value),0,300);
        $db=getDB();$q=$db->prepare('SELECT name,school_type FROM schools WHERE id=?');$q->execute([$actor['school_id']]);$school=$q->fetch(PDO::FETCH_ASSOC);
        $level=match($school['school_type']??null){'primary'=>'primary school','high_school'=>'high school','combined'=>'combined school','college'=>'college','university'=>'university',default=>'school'};$topic=$context['title']??$context['subject']??ucwords(str_replace(['-','_'],' ',$resource?:'record'));
        $suggestion=match($field){'title'=>ucwords(str_replace(['-','_'],' ',$context['category']??$resource?:'school update')),'description'=>"{$topic} for the {$level} community. Include the purpose, who should participate, the venue or delivery method, and the action required before the deadline.",'eligibility'=>"Eligible members of the {$level} community should review the stated role, age or academic requirements and provide any required supporting information before applying.",'subject'=>"{$school['name']}: {$topic}",'content'=>"Hello {name}, here is an update about {$topic}. Please review the details and required action. Contact {$school['name']} if you need help.",default=>"Confirm the relevant details for {$topic}, record the agreed action, responsible person and due date, and avoid including unnecessary personal information."};
        return ApiResponse::success(['field'=>$field,'suggestion'=>$suggestion,'engine'=>'local-policy-v1','saved'=>false],'Suggestion ready');
    }
}
