<?php
require_once __DIR__ . '/ContactFieldValidator.php';

/** Keeps the communications directory aligned with authoritative people records. */
final class ContactSyncService {
    private const TYPES = [
        'student' => 'student', 'parent' => 'parent', 'teacher' => 'staff',
        'staff' => 'staff', 'driver' => 'staff',
    ];

    public function __construct(private PDO $db) {}

    public function setSourceActive(int $schoolId, string $sourceType, int $sourceId, bool $active): void {
        if (!isset(self::TYPES[$sourceType]) || $sourceId < 1) throw new InvalidArgumentException('Unsupported contact source');
        $update = $this->db->prepare('UPDATE contacts SET source_active=?,updated_at=CURRENT_TIMESTAMP WHERE school_id=? AND source_type=? AND source_id=?');
        $update->execute([$active ? 1 : 0, $schoolId, $sourceType, $sourceId]);
    }

    public function syncSourceRecord(int $schoolId, int $actorId, string $sourceType, int $sourceId): int {
        $queries = [
            'student' => 'SELECT s.user_id,s.first_name,s.last_name,COALESCE(s.email,u.email) AS email,COALESCE(s.phone,u.phone) AS phone,s.status AS source_status FROM students s LEFT JOIN users u ON u.id=s.user_id AND u.school_id=s.school_id WHERE s.id=? AND s.school_id=?',
            'teacher' => 'SELECT t.user_id,t.first_name,t.last_name,COALESCE(t.email,u.email) AS email,COALESCE(t.phone,u.phone) AS phone,t.status AS source_status FROM teachers t LEFT JOIN users u ON u.id=t.user_id AND u.school_id=t.school_id WHERE t.id=? AND t.school_id=?',
            'parent' => 'SELECT user_id,first_name,last_name,email,phone,status AS source_status FROM parents WHERE id=? AND school_id=?',
            'staff' => 'SELECT user_id,first_name,last_name,email,phone,status AS source_status FROM staff WHERE id=? AND school_id=?',
            'driver' => 'SELECT d.user_id,COALESCE(d.first_name,u.first_name) AS first_name, COALESCE(d.last_name,u.last_name) AS last_name, COALESCE(d.email,u.email) AS email, COALESCE(d.phone,u.phone) AS phone,d.employment_status AS source_status FROM drivers d LEFT JOIN users u ON u.id=d.user_id AND u.school_id=d.school_id WHERE d.id=? AND d.school_id=?',
        ];
        if (!isset($queries[$sourceType])) throw new InvalidArgumentException('Unsupported contact source');
        $find = $this->db->prepare($queries[$sourceType]);
        $find->execute([$sourceId, $schoolId]);
        $record = $find->fetch(PDO::FETCH_ASSOC);
        if (!$record) throw new DomainException('Contact source record not found in the active school');
        $contactId = $this->sync($schoolId, $actorId, $sourceType, $sourceId, $record['user_id'] ? (int)$record['user_id'] : null, $record);
        $this->setSourceActive($schoolId, $sourceType, $sourceId, $record['source_status'] === 'active');
        return $contactId;
    }

    public function sync(int $schoolId, int $actorId, string $sourceType, int $sourceId, ?int $userId, array $data): int {
        if (!isset(self::TYPES[$sourceType]) || $sourceId < 1) throw new InvalidArgumentException('Unsupported contact source');
        $contact = ContactFieldValidator::validate([
            'first_name' => $data['first_name'] ?? '',
            'last_name' => $data['last_name'] ?? '',
            'email' => $data['email'] ?? '',
            'phone' => $data['phone'] ?? '',
            'contact_type' => self::TYPES[$sourceType],
        ], [], false);
        $first = $contact['first_name'];
        $last = $contact['last_name'];
        $email = $contact['email'];
        $phone = $contact['phone'];
        $lock = $this->db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql' ? ' FOR UPDATE' : '';
        $find = $this->db->prepare('SELECT id FROM contacts WHERE school_id=? AND source_type=? AND source_id=?' . $lock);
        $find->execute([$schoolId, $sourceType, $sourceId]);
        $ids = $find->fetchAll(PDO::FETCH_COLUMN);
        if (count($ids) > 1) throw new DomainException('Duplicate synchronized contacts must be reconciled before this record can be updated');
        if ($ids) {
            $id = (int)$ids[0];
            $update = $this->db->prepare('UPDATE contacts SET user_id=?,first_name=?,last_name=?,email=?,phone=?,contact_type=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND school_id=?');
            $update->execute([$userId, $first, $last ?: null, $email ?: null, $phone ?: null, self::TYPES[$sourceType], $id, $schoolId]);
            return $id;
        }
        $insert = $this->db->prepare('INSERT INTO contacts(school_id,user_id,source_type,source_id,first_name,last_name,email,phone,contact_type,created_by) VALUES(?,?,?,?,?,?,?,?,?,?)');
        $insert->execute([$schoolId, $userId, $sourceType, $sourceId, $first, $last ?: null, $email ?: null, $phone ?: null, self::TYPES[$sourceType], $actorId]);
        return (int)$this->db->lastInsertId();
    }
}
