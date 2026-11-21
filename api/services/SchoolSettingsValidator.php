<?php

final class SchoolSettingsValidator {
    private const STUDENT_COUNTS=['1-100','101-300','301-500','501-1000','1000+'];
    private const LIMITS=['name'=>255,'email'=>255,'phone'=>50,'address'=>1000,'city'=>100,'province'=>100,'postal_code'=>20,'registration_number'=>100,'principal_name'=>255,'student_count'=>50,'website'=>255,'logo'=>2048];

    public static function validate(array &$data): array {
        $errors=[];
        foreach(self::LIMITS as$key=>$limit)if(array_key_exists($key,$data)&&is_string($data[$key]))$data[$key]=$key==='registration_number'?trim($data[$key]," \t\n\r"):trim($data[$key]);
        if(array_key_exists('email',$data)&&is_string($data['email']))$data['email']=strtolower($data['email']);
        if(array_key_exists('email',$data)&&$data['email']!==''&&!filter_var($data['email'],FILTER_VALIDATE_EMAIL))$errors['email']='Email must be valid';
        if(array_key_exists('phone',$data)&&$data['phone']!==''&&!preg_match('/^\+?[0-9][0-9\s().-]{6,24}$/',trim((string)$data['phone'])))$errors['phone']='Phone must be valid';
        if(array_key_exists('website',$data)&&$data['website']!==''){$scheme=parse_url((string)$data['website'],PHP_URL_SCHEME);if(!filter_var($data['website'],FILTER_VALIDATE_URL)||!in_array(strtolower((string)$scheme),['http','https'],true))$errors['website']='Website must be a valid http or https URL';}
        if(array_key_exists('logo',$data)&&$data['logo']!==''){$scheme=parse_url((string)$data['logo'],PHP_URL_SCHEME);if(!filter_var($data['logo'],FILTER_VALIDATE_URL)||!in_array(strtolower((string)$scheme),['http','https'],true))$errors['logo']='Logo must be a valid http or https URL';}
        if(array_key_exists('year_founded',$data)&&$data['year_founded']!==''){$year=filter_var($data['year_founded'],FILTER_VALIDATE_INT);if($year===false||$year<1600||$year>(int)date('Y'))$errors['year_founded']='Year founded must be between 1600 and the current year';else$data['year_founded']=$year;}
        if(array_key_exists('student_count',$data)&&$data['student_count']!==''&&!in_array($data['student_count'],self::STUDENT_COUNTS,true))$errors['student_count']='Student count must use a supported range';
        if(array_key_exists('registration_number',$data)&&$data['registration_number']!==''&&(mb_strlen($data['registration_number'])<2||preg_match('/[\p{Cc}\p{Cf}]/u',$data['registration_number'])))$errors['registration_number']='Registration number must be valid';
        foreach(self::LIMITS as$key=>$limit)if(array_key_exists($key,$data)&&mb_strlen(trim((string)$data[$key]))>$limit)$errors[$key]=str_replace('_',' ',$key).' is too long';
        return $errors;
    }
}
