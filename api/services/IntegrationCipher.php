<?php
declare(strict_types=1);

/** Protects short-lived delegated credentials with a purpose-bound server key. */
final class IntegrationCipher
{
    private string $key;

    public function __construct(?string $encodedKey = null)
    {
        $encodedKey ??= (string)(getenv('INVOICES_INTEGRATION_STATE_KEY') ?: '');
        if (!preg_match('/^[a-f0-9]{64}$/i', $encodedKey)) {
            throw new RuntimeException('INVOICES_INTEGRATION_STATE_KEY must be a 32-byte hexadecimal key.');
        }
        $key = hex2bin($encodedKey);
        if ($key === false || strlen($key) !== 32) throw new RuntimeException('Invalid integration state key.');
        $this->key = $key;
    }

    public function encrypt(string $plaintext, string $purpose): string
    {
        if ($plaintext === '' || $purpose === '') throw new InvalidArgumentException('Protected value and purpose are required.');
        $nonce = random_bytes(12);
        $tag = '';
        $ciphertext = openssl_encrypt($plaintext, 'aes-256-gcm', $this->key, OPENSSL_RAW_DATA, $nonce, $tag, $purpose, 16);
        if ($ciphertext === false || strlen($tag) !== 16) throw new RuntimeException('Integration value encryption failed.');
        return self::encode($nonce.$tag.$ciphertext);
    }

    public function decrypt(string $protected, string $purpose): string
    {
        $payload = self::decode($protected);
        if (strlen($payload) < 29 || $purpose === '') throw new RuntimeException('Invalid protected integration value.');
        $plaintext = openssl_decrypt(substr($payload, 28), 'aes-256-gcm', $this->key, OPENSSL_RAW_DATA, substr($payload, 0, 12), substr($payload, 12, 16), $purpose);
        if (!is_string($plaintext) || $plaintext === '') throw new RuntimeException('Integration value authentication failed.');
        return $plaintext;
    }

    private static function encode(string $value): string
    {
        return rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
    }

    private static function decode(string $value): string
    {
        if (!preg_match('/^[A-Za-z0-9_-]+$/', $value)) throw new RuntimeException('Invalid protected integration encoding.');
        $decoded = base64_decode(strtr($value, '-_', '+/').str_repeat('=', (4 - strlen($value) % 4) % 4), true);
        if ($decoded === false) throw new RuntimeException('Invalid protected integration encoding.');
        return $decoded;
    }
}
