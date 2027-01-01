<?php
declare(strict_types=1);

final class HealthPilot
{
    public static function enabled(int $school): bool
    {
        if ($school <= 0) return false;
        static $checked = [];
        if (!isset($checked[$school])) {
            $query = getDB()->prepare("SELECT school_code FROM schools WHERE id=? AND status='active'");
            $query->execute([$school]);
            $checked[$school] = $query->fetchColumn() === 'cdb8e45382e08';
        }
        return $checked[$school];
    }
}
