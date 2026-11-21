<?php
/** Keeps the communications directory aligned with authoritative people records. */
final class ContactSyncService {
    private const TYPES = [
        'student' => 'student', 'parent' => 'parent', 'teacher' => 'staff',
        'staff' => 'staff', 'driver' => 'staff',
    ];

    public function __construct(private PDO $db) {}

    public function sync(int $schoolId, int $actorId, string $sourceType, int $sourceId, ?int $userId, array $data): int {
        if (!isset(self::TYPES[$sourceType]) || $sourceId < 1) throw new InvalidArgumentException('Unsupported contact source');
        $first = trim((string)($data['first_name'] ?? ''));
        $last = trim((string)($data['last_name'] ?? ''));
        $email = trim((string)($data['email'] ?? ''));
        $phone = trim((string)($data['phone'] ?? ''));
        if ($first === '') throw new InvalidArgumentException('Contact first name is required');
        if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) throw new InvalidArgumentException('Contact email is invalid');
        if (strlen($first) > 100 || strlen($last) > 100 || strlen($email) > 255 || strlen($phone) > 50) {
            throw new InvalidArgumentException('Contact details exceed supported lengths');
        }
        $find = $this->db->prepare('SELECT id FROM contacts WHERE school_id=? AND source_type=? AND source_id=? FOR UPDATE');
        $find->execute([$schoolId, $sourceType, $sourceId]);
        $ids = $find->fetchAll(PDO::FETCH_COLUMN);
        if (count($ids) > 1) throw new DomainException('Duplicate synchronized contacts must be reconciled before this record can be updated');
        if ($ids) {
            $id = (int)$ids[0];
            $update = $this->db->prepare('UPDATE contacts SET user_id=?,first_name=?,last_name=?,email=?,phone=?,contact_type=?,updated_at=NOW() WHERE id=? AND school_id=?');
            $update->execute([$userId, $first, $last ?: null, $email ?: null, $phone ?: null, self::TYPES[$sourceType], $id, $schoolId]);
            return $id;
        }
        $insert = $this->db->prepare('INSERT INTO contacts(school_id,user_id,source_type,source_id,first_name,last_name,email,phone,contact_type,created_by) VALUES(?,?,?,?,?,?,?,?,?,?)');
        $insert->execute([$schoolId, $userId, $sourceType, $sourceId, $first, $last ?: null, $email ?: null, $phone ?: null, self::TYPES[$sourceType], $actorId]);
        return (int)$this->db->lastInsertId();
    }
}
