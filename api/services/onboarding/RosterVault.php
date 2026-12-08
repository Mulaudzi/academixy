<?php
declare(strict_types=1);

final class RosterVault
{
    public function __construct(private string $key)
    {
        if (strlen($key) !== 32) throw new RuntimeException('Roster encryption is unavailable.');
    }

    public static function fromEnvironment(): self
    {
        $key = base64_decode((string)getenv('ROSTER_IMPORT_KEY_B64'), true);
        return new self($key === false ? '' : $key);
    }

    public function seal(array $data, string $context): string
    {
        $dataKey = random_bytes(32);
        try {
            return base64_encode(
                $this->encrypt($dataKey, $this->key, 'key:'.$context).
                $this->encrypt(json_encode($data, JSON_THROW_ON_ERROR), $dataKey, 'data:'.$context)
            );
        } finally {
            if (function_exists('sodium_memzero')) sodium_memzero($dataKey);
        }
    }

    public function open(string $encoded, string $context): array
    {
        $bytes = base64_decode($encoded, true);
        if ($bytes === false || strlen($bytes) < 88) throw new RuntimeException('Roster ciphertext is invalid.');
        $dataKey = $this->decrypt(substr($bytes, 0, 60), $this->key, 'key:'.$context);
        try {
            return json_decode($this->decrypt(substr($bytes, 60), $dataKey, 'data:'.$context), true, 64, JSON_THROW_ON_ERROR);
        } finally {
            if (function_exists('sodium_memzero')) sodium_memzero($dataKey);
        }
    }

    private function encrypt(string $value, string $key, string $context): string
    {
        $nonce = random_bytes(12);
        $sealed = openssl_encrypt($value, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $nonce, $tag, $context, 16);
        if ($sealed === false) throw new RuntimeException('Roster encryption failed.');
        return $nonce.$tag.$sealed;
    }

    private function decrypt(string $sealed, string $key, string $context): string
    {
        $plain = openssl_decrypt(substr($sealed, 28), 'aes-256-gcm', $key, OPENSSL_RAW_DATA,
            substr($sealed, 0, 12), substr($sealed, 12, 16), $context);
        if ($plain === false) throw new RuntimeException('Roster ciphertext does not match this school or operation.');
        return $plain;
    }
}
