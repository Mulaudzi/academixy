<?php

final class MessageTemplateValidator
{
    private const CATEGORIES = ['General','Finance','Attendance','Academic','Events'];
    private const PLACEHOLDERS = ['student_name','parent_name','name','email','phone','date','time'];

    public static function placeholders(): array
    {
        return self::PLACEHOLDERS;
    }

    public static function validate(array $data): array
    {
        foreach (['name','type','category','subject','content','body','status'] as $field) {
            if (isset($data[$field]) && !is_string($data[$field])) return ['error' => "Template {$field} must be text"];
        }
        $name = trim((string)($data['name'] ?? ''));
        $type = $data['type'] ?? '';
        $category = trim((string)($data['category'] ?? 'General'));
        $subject = trim((string)($data['subject'] ?? ''));
        $content = trim((string)($data['content'] ?? $data['body'] ?? ''));
        $status = $data['status'] ?? 'active';
        if ($name === '' || mb_strlen($name) > 100) return ['error' => 'Template name is required and must not exceed 100 characters'];
        if (!in_array($type, ['sms','email'], true)) return ['error' => 'Template type must be sms or email'];
        if ($content === '' || mb_strlen($content) > 10000) return ['error' => 'Template content is required and must not exceed 10000 characters'];
        if ($type === 'email' && ($subject === '' || mb_strlen($subject) > 255)) return ['error' => 'Email subject is required and must not exceed 255 characters'];
        if ($type === 'sms' && mb_strlen($subject) > 255) return ['error' => 'Subject must not exceed 255 characters'];
        if (!in_array($status, ['active','inactive'], true)) return ['error' => 'Invalid template status'];
        if (!in_array($category, self::CATEGORIES, true)) return ['error' => 'Invalid template category'];
        $templateText = $subject . ' ' . $content;
        preg_match_all('/\{([^{}]*)\}/u', $templateText, $matches);
        $withoutTokens = preg_replace('/\{[^{}]*\}/u', '', $templateText);
        if (str_contains($withoutTokens ?? '', '{') || str_contains($withoutTokens ?? '', '}')) return ['error' => 'Invalid placeholder syntax'];
        $variables = array_values(array_unique($matches[1] ?? []));
        $unsupported = array_values(array_diff($variables, self::PLACEHOLDERS));
        if ($unsupported) return ['error' => 'Unsupported placeholders: ' . implode(', ', $unsupported)];
        return compact('name','type','category','subject','content','status','variables');
    }
}
