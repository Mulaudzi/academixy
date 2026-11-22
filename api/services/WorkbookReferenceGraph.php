<?php

/** Validates explicit, school-local links between rows in one reviewed workbook. */
final class WorkbookReferenceGraph {
    private const OWNERS=[
        'teachers'=>'teacher',
        'classes'=>'class',
        'parents'=>'parent',
        'students'=>'student',
    ];
    private const TARGETS=[
        'teacher_ref'=>'teachers',
        'class_ref'=>'classes',
        'parent_ref'=>'parents',
        'student_ref'=>'students',
    ];

    /** @return array<int,array{resource:string,row:int,message:string}> */
    public static function validate(array $sections): array {
        $aliases=[];$errors=[];
        foreach(self::OWNERS as$resource=>$kind){
            foreach($sections[$resource]??[]as$item){
                $ref=trim((string)($item['values']['import_ref']??''));
                if($ref==='')continue;
                if(!preg_match('/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/D',$ref)){$errors[]=self::error($resource,$item,'import_ref must be 1-64 letters, numbers, dots, underscores or hyphens');continue;}
                if(isset($aliases[$resource][$ref])){$errors[]=self::error($resource,$item,"import_ref '{$ref}' is duplicated in the {$resource} worksheet");continue;}
                $aliases[$resource][$ref]=true;
            }
        }
        foreach($sections as$resource=>$items)foreach($items as$item)foreach(self::TARGETS as$field=>$target){
            $ref=trim((string)($item['values'][$field]??''));if($ref==='')continue;
            $codeField=substr($field,0,-4).'_code';
            if(trim((string)($item['values'][$codeField]??''))!==''){$errors[]=self::error($resource,$item,"Use either {$field} for this workbook or {$codeField} for an existing record, not both");continue;}
            if(!preg_match('/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/D',$ref)){$errors[]=self::error($resource,$item,"{$field} must be 1-64 letters, numbers, dots, underscores or hyphens");continue;}
            if(!isset($aliases[$target][$ref]))$errors[]=self::error($resource,$item,"{$field} '{$ref}' does not match an import_ref in the {$target} worksheet");
        }
        return $errors;
    }

    public static function ownKind(string $resource): ?string {return self::OWNERS[$resource]??null;}

    private static function error(string $resource,array $item,string $message): array {
        return ['resource'=>$resource,'row'=>(int)($item['row']??0),'message'=>$message];
    }
}
