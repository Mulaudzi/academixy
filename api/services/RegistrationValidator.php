<?php

final class RegistrationValidator {
    public const SCHOOL_TYPES = ['primary', 'high_school', 'combined', 'college', 'university'];
    private const STUDENT_COUNTS = ['1-100', '101-300', '301-500', '501-1000', '1000+'];

    public static function validate(array $data): array {
        $errors = [];
        foreach (['email','password','first_name','last_name','phone','subscription_tier','school_name','school_type','province','principal_name','student_count'] as $field) {
            if (!isset($data[$field]) || trim((string)$data[$field]) === '') $errors[$field] = str_replace('_', ' ', $field) . ' is required';
        }
        foreach (['first_name','last_name','principal_name'] as $field) {
            if (!empty($data[$field]) && (!preg_match("/^[\\p{L}\\p{M}][\\p{L}\\p{M}\\s'.-]*$/u", (string)$data[$field]) || mb_strlen(trim((string)$data[$field])) > 100)) $errors[$field] = 'Enter a valid name';
        }
        foreach (['email','school_email','billing_email','group_email'] as $field) {
            if (!empty($data[$field]) && !filter_var($data[$field], FILTER_VALIDATE_EMAIL)) $errors[$field] = 'Enter a valid email address';
        }
        foreach (['phone','school_phone','group_phone'] as $field) {
            if (!empty($data[$field]) && !preg_match('/^\\+?[0-9][0-9\\s().-]{6,24}$/', trim((string)$data[$field]))) $errors[$field] = 'Enter a valid phone number';
        }
        if (!empty($data['website'])) {
            $scheme = parse_url((string)$data['website'], PHP_URL_SCHEME);
            if (!filter_var($data['website'], FILTER_VALIDATE_URL) || !in_array(strtolower((string)$scheme), ['http','https'], true)) $errors['website'] = 'Enter a valid http or https URL';
        }
        if (!empty($data['year_founded'])) {
            $year = filter_var($data['year_founded'], FILTER_VALIDATE_INT);
            if ($year === false || $year < 1600 || $year > (int)date('Y')) $errors['year_founded'] = 'Enter a valid founding year';
        }
        if (!empty($data['school_type']) && !in_array($data['school_type'], self::SCHOOL_TYPES, true)) $errors['school_type'] = 'Select a valid school type';
        if (!empty($data['student_count']) && !in_array($data['student_count'], self::STUDENT_COUNTS, true)) $errors['student_count'] = 'Select a valid student count range';
        if (!empty($data['subscription_tier']) && !in_array($data['subscription_tier'], ['essential','prestige','legacy'], true)) $errors['subscription_tier'] = 'Select a valid subscription tier';
        if (isset($data['password']) && strlen((string)$data['password']) < 10) $errors['password'] = 'Password must be at least 10 characters';
        foreach (['school_name'=>255,'city'=>100,'province'=>100,'address'=>1000,'school_registration'=>100] as $field=>$max) {
            if (!empty($data[$field]) && mb_strlen(trim((string)$data[$field])) > $max) $errors[$field] = 'Value is too long';
        }
        if (($data['subscription_tier'] ?? '') === 'legacy') {
            if (empty($data['organization_name'])) $errors['organization_name'] = 'Organization name is required';
            if (filter_var($data['number_of_schools'] ?? null, FILTER_VALIDATE_INT, ['options'=>['min_range'=>2,'max_range'=>10000]]) === false) $errors['number_of_schools'] = 'Enter at least two schools';
            foreach(['group_email','group_phone','group_address','group_city','group_province'] as $field)if(trim((string)($data[$field]??''))==='')$errors[$field]=str_replace('_',' ',$field).' is required';
        }
        return $errors;
    }
}
