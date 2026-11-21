<?php

class DomainEventService {
    public function __construct(private PDO $db) {}

    public function append(int $schoolId, ?int $actorId, string $aggregateType, string $aggregateId, string $eventType, array $payload, string $idempotencyKey): string {
        $uuid=$this->uuid();
        $json=json_encode($payload,JSON_THROW_ON_ERROR|JSON_UNESCAPED_SLASHES);
        $stmt=$this->db->prepare('INSERT INTO domain_events(event_uuid,school_id,actor_user_id,aggregate_type,aggregate_id,event_type,payload_json,idempotency_key) VALUES(?,?,?,?,?,?,?,?)');
        $stmt->execute([$uuid,$schoolId,$actorId,$aggregateType,$aggregateId,$eventType,$json,$idempotencyKey]);
        return $uuid;
    }

    private function uuid(): string {
        $bytes=random_bytes(16);
        $bytes[6]=chr((ord($bytes[6])&0x0f)|0x40);
        $bytes[8]=chr((ord($bytes[8])&0x3f)|0x80);
        $hex=bin2hex($bytes);
        return substr($hex,0,8).'-'.substr($hex,8,4).'-'.substr($hex,12,4).'-'.substr($hex,16,4).'-'.substr($hex,20);
    }
}
