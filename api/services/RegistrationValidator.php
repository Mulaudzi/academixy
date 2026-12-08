<?php
require_once __DIR__.'/OwnerSetupPlan.php';

final class RegistrationValidator {
    public const PASSWORD_MIN_LENGTH = 8;
    public const SCHOOL_TYPES = ['primary', 'high_school', 'combined', 'college', 'university'];
    public const PROVINCES = ['Eastern Cape','Free State','Gauteng','KwaZulu-Natal','Limpopo','Mpumalanga','Northern Cape','North West','Western Cape'];
    private const STUDENT_COUNTS = ['1-100', '101-300', '301-500', '501-1000', '1000+'];

    public static function normalize(array $data): array {
        $emails = ['email','school_email','billing_email','group_email'];
        foreach ($data as $field => $value) {
            if (!is_string($value) || $field === 'password') continue;
            $data[$field] = $field === 'school_registration' ? trim($value," \t\n\r") : trim($value);
            if (in_array($field, $emails, true)) $data[$field] = strtolower($data[$field]);
        }
        return $data;
    }

    public static function validate(array $data, bool $centralIdentity = false, bool $dbeMatch = false): array {
        $errors = [];
        $required=['email','first_name','last_name','phone','subscription_tier','school_name','school_type','province','city','address','school_phone','principal_name','student_count'];
        if($dbeMatch)$required=array_diff($required,['city','address','school_phone']);
        if(!$centralIdentity)$required[]='password';
        foreach ($required as $field) {
            if (!isset($data[$field]) || trim((string)$data[$field]) === '') $errors[$field] = str_replace('_', ' ', $field) . ' is required';
        }
        foreach (['first_name','last_name','principal_name'] as $field) {
            $length = mb_strlen(trim((string)($data[$field] ?? '')));
            if ($length > 0 && ($length < 2 || $length > 100 || !preg_match("/^[\\p{L}\\p{M}][\\p{L}\\p{M}\\s'.-]*$/u", trim((string)$data[$field])))) $errors[$field] = 'Enter a valid name';
        }
        foreach (['email','school_email','billing_email','group_email'] as $field) {
            $value = trim((string)($data[$field] ?? ''));
            if ($value !== '' && (strlen($value) > 254 || !filter_var($value, FILTER_VALIDATE_EMAIL))) $errors[$field] = 'Enter a valid email address';
        }
        foreach ($dbeMatch ? ['phone','group_phone'] : ['phone','school_phone','group_phone'] as $field) {
            if (!empty($data[$field]) && !preg_match('/^\\+?[0-9][0-9\\s().-]{6,24}$/', trim((string)$data[$field]))) $errors[$field] = 'Enter a valid phone number';
        }
        if (!empty($data['website'])) {
            $website = trim((string)$data['website']);
            $scheme = parse_url($website, PHP_URL_SCHEME);
            if (strlen($website) > 255 || !filter_var($website, FILTER_VALIDATE_URL) || !in_array(strtolower((string)$scheme), ['http','https'], true)) $errors['website'] = 'Enter a valid http or https URL';
        }
        if (!empty($data['year_founded'])) {
            $year = filter_var($data['year_founded'], FILTER_VALIDATE_INT);
            if ($year === false || $year < 1600 || $year > (int)date('Y')) $errors['year_founded'] = 'Enter a valid founding year';
        }
        if (!empty($data['school_type']) && !in_array($data['school_type'], self::SCHOOL_TYPES, true)) $errors['school_type'] = 'Select a valid school type';
        foreach (['province','group_province'] as $field) {
            if (!empty($data[$field]) && !in_array($data[$field], self::PROVINCES, true)) $errors[$field] = 'Select a valid South African province';
        }
        $schoolRegistration = trim((string)($data['school_registration'] ?? '')," \t\n\r");
        if ($schoolRegistration !== '' && (mb_strlen($schoolRegistration) < 2 || preg_match('/[\p{Cc}\p{Cf}]/u', $schoolRegistration))) {
            $errors['school_registration'] = 'Enter a valid school registration number';
        }
        if (!empty($data['student_count']) && !in_array($data['student_count'], self::STUDENT_COUNTS, true)) $errors['student_count'] = 'Select a valid student count range';
        if (!empty($data['subscription_tier']) && !in_array($data['subscription_tier'], ['essential','prestige','legacy'], true)) $errors['subscription_tier'] = 'Select a valid subscription tier';
        if (!$centralIdentity && isset($data['password'])) {
            $password = (string)$data['password'];
            if (strlen($password) < self::PASSWORD_MIN_LENGTH || strlen($password) > 1024 || !preg_match('/[\\p{L}]/u', $password) || !preg_match('/[0-9]/', $password)) {
                $errors['password'] = 'Use 8 to 1024 characters with at least one letter and one number';
            }
        }
        foreach (['school_name'=>255,'city'=>100,'province'=>100,'address'=>1000,'school_registration'=>100,'school_phone'=>$dbeMatch ? 50 : 25,'organization_name'=>255,'group_address'=>1000,'group_city'=>100,'group_province'=>100,'group_phone'=>25] as $field=>$max) {
            $length = mb_strlen(trim((string)($data[$field] ?? '')));
            if ($length > $max || ($field === 'school_name' && $length > 0 && $length < 2)) $errors[$field] = 'Enter a valid value';
        }
        if (($data['subscription_tier'] ?? '') === 'legacy') {
            if (empty($data['organization_name'])) $errors['organization_name'] = 'Organization name is required';
            if (filter_var($data['number_of_schools'] ?? null, FILTER_VALIDATE_INT, ['options'=>['min_range'=>2,'max_range'=>10000]]) === false) $errors['number_of_schools'] = 'Enter at least two schools';
            foreach(['group_email','group_phone','group_address','group_city','group_province'] as $field)if(trim((string)($data[$field]??''))==='')$errors[$field]=str_replace('_',' ',$field).' is required';
        }
        try {
            OwnerSetupPlan::selected($data['setup_areas'] ?? null);
        } catch (DomainException $error) {
            $errors['setup_areas'] = $error->getMessage();
        }
        return $errors;
    }
}
