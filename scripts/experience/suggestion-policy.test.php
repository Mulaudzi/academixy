<?php
putenv('JWT_SECRET=synthetic-static-test-secret-32-bytes-minimum');
require_once __DIR__.'/../../api/controllers/SuggestionController.php';

$reflection=new ReflectionClass(SuggestionController::class);
$fields=$reflection->getConstant('FIELDS');
$resources=$reflection->getConstant('RESOURCE_FIELDS');
if($fields!==['title','description','eligibility','notes','remarks','subject','content'])throw new RuntimeException('Suggestion fields must remain descriptive only');
if($resources!==['tasks'=>['title','description'],'events'=>['title','description'],'opportunities'=>['title','description','eligibility'],'assignments'=>['title','description'],'message-template'=>['subject','content'],'campaign'=>['subject','content'],'subjects'=>['description'],'transportroutes'=>['description']])throw new RuntimeException('Suggestion workflow fields changed without review');
foreach(['password','email','phone','marks_obtained','medical_info'] as $sensitive)if(in_array($sensitive,$fields,true))throw new RuntimeException("Sensitive suggestion field enabled: $sensitive");
foreach($resources as $resource=>$enabled)foreach(['password','email','phone','marks_obtained','medical_info','diagnosis','treatment'] as $sensitive)if(in_array($sensitive,$enabled,true))throw new RuntimeException("Sensitive suggestion enabled for $resource: $sensitive");
echo "suggestion policy: PASS\n";
