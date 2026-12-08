<?php
declare(strict_types=1);

final class OwnerSetupPlan
{
    public const AREAS = [
        'school_profile',
        'roles_permissions',
        'people',
        'approval_rules',
        'academics',
        'attendance',
        'finance',
        'communications',
        'campus_life',
        'reports',
    ];

    public const REQUIRED = ['school_profile','roles_permissions','people','approval_rules'];

    public static function selected(mixed $value): array
    {
        if ($value === null) return self::AREAS;
        if (!is_array($value) || array_is_list($value) === false) {
            throw new DomainException('Choose setup areas from the available checklist.',422);
        }
        $selected = [];
        foreach ($value as $id) {
            if (!is_string($id) || !in_array($id,self::AREAS,true)) {
                throw new DomainException('Choose setup areas from the available checklist.',422);
            }
            if (!in_array($id,$selected,true)) $selected[] = $id;
        }
        foreach (self::REQUIRED as $id) {
            if (!in_array($id,$selected,true)) {
                throw new DomainException('The school profile, people, permissions and approval rules are required setup areas.',422);
            }
        }
        return array_values(array_filter(self::AREAS,static fn(string $id): bool => in_array($id,$selected,true)));
    }

    public static function completed(mixed $value,array $selected): array
    {
        if ($value === null) return [];
        if (!is_array($value) || array_is_list($value) === false) return [];
        $completed = [];
        foreach ($value as $id) {
            if (is_string($id) && in_array($id,$selected,true) && !in_array($id,$completed,true)) $completed[] = $id;
        }
        return array_values(array_filter(self::AREAS,static fn(string $id): bool => in_array($id,$completed,true)));
    }

    public static function fromJson(mixed $json,array $fallback): array
    {
        if (!is_string($json) || $json==='') return $fallback;
        try {
            $decoded = json_decode($json,true,16,JSON_THROW_ON_ERROR);
            return is_array($decoded) && array_is_list($decoded) ? $decoded : $fallback;
        } catch (JsonException) {
            return $fallback;
        }
    }
}
