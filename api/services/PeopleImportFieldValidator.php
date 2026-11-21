<?php

final class PeopleImportFieldValidator {
    public static function validate(array $row): array {
        $errors=[];
        foreach($row as $field=>$raw)if(is_string($raw)&&preg_match('/[\p{Cc}\p{Cf}]/u',$raw))$errors[]="{$field} contains unsupported control characters";
        foreach(['first_name','last_name'] as $field){
            $value=trim((string)($row[$field]??''));
            if($value!==''&&(mb_strlen($value)<2||mb_strlen($value)>100||!preg_match("/^[\\p{L}\\p{M}][\\p{L}\\p{M}\\s'.-]*$/u",$value)))$errors[]="{$field} is invalid";
        }
        foreach(['parent_name','emergency_contact_name'] as $field){
            $value=trim((string)($row[$field]??''));
            if($value!==''&&(mb_strlen($value)<2||preg_match('/[\p{Cc}\p{Cf}]/u',$value)))$errors[]="{$field} is invalid";
        }
        foreach(['phone','alternate_phone','parent_phone','emergency_contact_phone'] as $field){
            $value=trim((string)($row[$field]??''));
            if($value!==''&&!preg_match('/^\+?[0-9][0-9\s().-]{6,24}$/',$value))$errors[]="{$field} is invalid";
        }
        return $errors;
    }
}
