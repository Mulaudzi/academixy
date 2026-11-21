<?php

final class ContactFieldValidator
{
    public static function validate(array $data, array $current = [], bool $requireChannel = true): array
    {
        $value = static function (string $key) use ($data, $current): string {
            $raw = array_key_exists($key, $data) ? $data[$key] : ($current[$key] ?? '');
            if ($raw !== null && !is_scalar($raw)) {
                throw new InvalidArgumentException("{$key} must be text");
            }
            $text = (string)($raw ?? '');
            $controlCheck = $key === 'notes' ? str_replace(["\r", "\n", "\t"], '', $text) : $text;
            if (preg_match('/[\p{Cc}\p{Cf}]/u', $controlCheck)) {
                throw new InvalidArgumentException("{$key} contains unsupported control characters");
            }
            return trim($text);
        };

        $contact = [
            'first_name' => $value('first_name'),
            'last_name' => $value('last_name'),
            'email' => strtolower($value('email')),
            'phone' => $value('phone'),
            'contact_type' => $value('contact_type') ?: 'parent',
            'relationship' => $value('relationship'),
            'notes' => $value('notes'),
        ];

        if ($contact['first_name'] === '' || ($requireChannel && $contact['phone'] === '' && $contact['email'] === '')) {
            throw new InvalidArgumentException('First name and either phone or email are required');
        }
        foreach (['first_name', 'last_name'] as $field) {
            $name = $contact[$field];
            if ($name !== '' && (mb_strlen($name) < 2 || !preg_match("/^[\\p{L}\\p{M}][\\p{L}\\p{M}\\s'.-]*$/u", $name))) {
                throw new InvalidArgumentException("{$field} is invalid");
            }
        }
        if ($contact['email'] !== '' && !filter_var($contact['email'], FILTER_VALIDATE_EMAIL)) {
            throw new InvalidArgumentException('Contact email is invalid');
        }
        if ($contact['phone'] !== '' && !preg_match('/^\+?[0-9][0-9\s().-]{6,24}$/', $contact['phone'])) {
            throw new InvalidArgumentException('Contact phone is invalid');
        }
        if (!in_array($contact['contact_type'], ['parent', 'student', 'staff', 'external'], true)) {
            throw new InvalidArgumentException('Contact type is invalid');
        }
        foreach (['first_name' => 100, 'last_name' => 100, 'email' => 255, 'phone' => 20, 'relationship' => 50] as $field => $limit) {
            if (mb_strlen($contact[$field]) > $limit) {
                throw new InvalidArgumentException("{$field} exceeds {$limit} characters");
            }
        }
        if (mb_strlen($contact['notes']) > 5000) {
            throw new InvalidArgumentException('notes exceeds 5000 characters');
        }

        return $contact;
    }
}
