<?php
class PasswordPolicy {
    public const MINIMUM = 8;
    public static function minimum(PDO $db,int $school): int {$q=$db->prepare("SELECT setting_value FROM system_settings WHERE school_id=? AND setting_key='security' ORDER BY id DESC LIMIT 1");$q->execute([$school]);$policy=json_decode($q->fetchColumn()?:'{}',true);return max(self::MINIMUM,min(128,(int)($policy['password_min_length']??self::MINIMUM)));}
    public static function valid(PDO $db,int $school,string $password): bool {return strlen($password)>=self::minimum($db,$school);}
}
