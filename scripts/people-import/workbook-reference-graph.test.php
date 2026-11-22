<?php
require __DIR__.'/../../api/services/WorkbookReferenceGraph.php';
function expectWorkbook(bool $condition,string $message):void{if(!$condition)throw new RuntimeException($message);}
function row(int $row,array $values):array{return ['row'=>$row,'values'=>$values];}

$valid=[
    'teachers'=>[row(2,['import_ref'=>'teacher-a'])],
    'classes'=>[row(2,['import_ref'=>'class-a','teacher_ref'=>'teacher-a','teacher_code'=>''])],
    'parents'=>[row(2,['import_ref'=>'parent-a','student_ref'=>'student-a','student_code'=>''])],
    'students'=>[row(2,['import_ref'=>'student-a','class_ref'=>'class-a','class_code'=>'','parent_ref'=>'parent-a','parent_code'=>''])],
];
expectWorkbook(WorkbookReferenceGraph::validate($valid)===[],'Valid cross-sheet reference graph was rejected');

$invalid=$valid;
$invalid['teachers'][]=row(3,['import_ref'=>'teacher-a']);
$invalid['classes'][0]['values']['teacher_code']='EXISTING';
$invalid['students'][0]['values']['parent_ref']='missing-parent';
$invalid['students'][0]['values']['class_ref']='invalid ref';
$messages=array_column(WorkbookReferenceGraph::validate($invalid),'message');
foreach(['duplicated','either teacher_ref','does not match','class_ref must be']as$needle)expectWorkbook((bool)array_filter($messages,fn($message)=>str_contains($message,$needle)),"Missing workbook graph refusal: {$needle}");
expectWorkbook(WorkbookReferenceGraph::ownKind('students')==='student'&&WorkbookReferenceGraph::ownKind('staff')===null,'Owner resource map is invalid');
echo "workbook reference graph: PASS\n";
