<?php
declare(strict_types=1);

final class AcademixyJitsiPilot
{
    public const ROOM_PATTERN = '/\Aacr-[a-f0-9]{32}\z/';
    public const SCHOOL_CODE = 'cdb8e45382e08';

    private function __construct(
        public readonly string $origin,
        public readonly string $classCode,
        private readonly string $issuer,
        private readonly string $secret,
    ) {}

    public static function fromEnvironment(): ?self
    {
        if (getenv('ACADEMIXY_JITSI_RECORDING_PILOT') !== 'true') return null;

        $origin = rtrim((string)getenv('ACADEMIXY_JITSI_ORIGIN'), '/');
        $classCode = (string)getenv('ACADEMIXY_JITSI_TEST_CLASS_CODE');
        $issuer = (string)getenv('ACADEMIXY_JITSI_APP_ID');
        $secret = (string)getenv('ACADEMIXY_JITSI_APP_SECRET');
        if (!preg_match('~\Ahttps://[a-z0-9.-]+(?::[0-9]{1,5})?\z~D', $origin)
            || !preg_match('/\A[A-Za-z0-9]{13}\z/', $classCode)
            || !preg_match('/\A[a-z0-9_-]{3,64}\z/', $issuer)
            || strlen($secret) < 32) {
            throw new DomainException('Recording pilot configuration is incomplete', 503);
        }

        return new self($origin, $classCode, $issuer, $secret);
    }

    public function classId(PDO $db): ?int
    {
        $query = $db->prepare("SELECT c.id FROM classes c
            JOIN schools s ON s.id=c.school_id AND s.status='active'
            WHERE BINARY s.school_code=? AND BINARY c.class_code=? AND c.status='active'");
        $query->execute([self::SCHOOL_CODE, $this->classCode]);
        $id = $query->fetchColumn();
        return $id === false ? null : (int)$id;
    }

    public function ticket(string $room, string $participant, bool $moderator, int $ends): string
    {
        $now = time();
        if (!preg_match(self::ROOM_PATTERN, $room) || $ends <= $now) {
            throw new DomainException('This lesson has ended', 404);
        }
        $claims = [
            'iss'=>$this->issuer, 'aud'=>$this->issuer, 'sub'=>parse_url($this->origin, PHP_URL_HOST),
            'room'=>$room, 'iat'=>$now, 'nbf'=>$now-5, 'exp'=>min($ends, $now+120),
            'context'=>[
                'user'=>[
                    'id'=>$participant, 'name'=>$moderator ? 'Test teacher' : 'Test learner',
                    'affiliation'=>$moderator ? 'owner' : 'member',
                ],
                'features'=>['recording'=>$moderator, 'livestreaming'=>false, 'transcription'=>false],
            ],
        ];
        $token = self::base64Url('{"alg":"HS256","typ":"JWT"}').'.'.self::base64Url(json_encode($claims, JSON_THROW_ON_ERROR));
        return $token.'.'.self::base64Url(hash_hmac('sha256', $token, $this->secret, true));
    }

    private static function base64Url(string $value): string
    {
        return rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
    }
}

