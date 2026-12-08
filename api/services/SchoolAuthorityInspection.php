<?php
declare(strict_types=1);

final class SchoolAuthorityInspection
{
    public const PATH = '/internal/school-authority/inspect';
    private const WORKLOAD = 'ieosuia-qr';
    public const ISSUER = 'https://auth.ieosuia.com';
    private const FIXTURE_ISSUER = 'https://auth.invoice-acceptance.test:8443';
    public const OPERATIONS = ['qr:render:school', 'qr:school:create', 'qr:school:read'];
    private const FIELDS = ['schema_version', 'request_id', 'workload_id', 'audience', 'service_client_id', 'operation', 'school_code', 'grant_id', 'grant_version'];

    public static function issuer(): string
    {
        if (getenv('APP_ENV') === 'local' && getenv('ACADEMIXY_CHECKPOINT') === 'isolated-synthetic-v1'
            && getenv('DB_HOST') === '127.0.0.1'
            && preg_match('/\Aacademixy_local_[a-z0-9]+\z/', (string)getenv('DB_NAME'))
            && getenv('AUTH_ISSUER') === self::FIXTURE_ISSUER) {
            return self::FIXTURE_ISSUER;
        }
        return self::ISSUER;
    }

    public static function respond(string $method): void
    {
        header('Content-Type: application/json');
        header('Cache-Control: no-store');
        $status = 503;
        $body = ['error' => 'school_authority_unavailable'];
        if ($method !== 'POST') {
            header('Allow: POST');
            $status = 405;
            $body = ['error' => 'method_not_allowed'];
        } elseif (getenv('SCHOOL_AUTHORITY_QR_ENABLED') === 'true') {
            try {
                $raw = file_get_contents('php://input', false, null, 0, 16385);
                [$status, $body] = self::inspect(
                    (string) $raw,
                    $_SERVER['HTTP_AUTHORIZATION'] ?? '',
                    $_SERVER['HTTP_X_REQUEST_ID'] ?? '',
                    (string) getenv('SCHOOL_AUTHORITY_QR_TOKEN_SHA256'),
                    (string) getenv('SCHOOL_AUTHORITY_QR_SERVICE_CLIENT_ID'),
                    static fn(): PDO => getDB()
                );
            } catch (Throwable) {
                error_log('School authority inspection unavailable');
            }
        }
        http_response_code($status);
        echo json_encode($body, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES);
    }

    public static function inspect(string $raw, string $bearer, string $requestId, string $hash, string $client, callable $connect): array
    {
        if (!preg_match('/\A[a-f0-9]{64}\z/', $hash) || !preg_match('/\A[A-Za-z0-9._:-]{1,120}\z/', $client)) {
            return [503, ['error' => 'school_authority_unavailable']];
        }
        if (!preg_match('/\ABearer ([A-Za-z0-9._~-]{32,256})\z/i', $bearer, $matches)
            || !hash_equals($hash, hash('sha256', $matches[1]))) {
            return [401, ['error' => 'workload_auth_required']];
        }
        $request = strlen($raw) <= 16384 ? json_decode($raw, true, 8) : null;
        if (!is_array($request) || count($request) !== count(self::FIELDS) || array_diff(self::FIELDS, array_keys($request))
            || $request['schema_version'] !== 1 || !preg_match('/\A[a-f0-9]{24}\z/', $requestId) || $request['request_id'] !== $requestId
            || !is_string($request['school_code']) || !preg_match('/\Aschool_[A-Za-z0-9]{13}\z/', $request['school_code'])
            || !is_string($request['grant_id']) || !preg_match('/\A[A-Za-z0-9._:-]{1,120}\z/', $request['grant_id'])
            || !is_int($request['grant_version']) || $request['grant_version'] < 1) {
            return [400, ['error' => 'invalid_inspection']];
        }
        if ($request['workload_id'] !== self::WORKLOAD || $request['audience'] !== self::WORKLOAD
            || $request['service_client_id'] !== $client || !in_array($request['operation'], self::OPERATIONS, true)) {
            return [200, ['allow' => false]];
        }

        $db = $connect();
        $db->beginTransaction();
        try {
            $query = $db->prepare("SELECT g.*, TIMESTAMPDIFF(SECOND,'1970-01-01 00:00:00',g.expires_at) AS expiry,
                s.school_code AS current_school_code, s.status AS school_status, u.status AS user_status,
                u.school_id AS primary_school_id, u.identity_issuer, u.identity_subject
                FROM school_authority_grants g JOIN schools s ON s.id=g.school_id JOIN users u ON u.id=g.actor_id
                WHERE g.workload_id=? AND g.grant_id=? AND g.version=? AND g.operation=? FOR UPDATE");
            $query->execute([self::WORKLOAD, $request['grant_id'], $request['grant_version'], $request['operation']]);
            $grant = $query->fetch(PDO::FETCH_ASSOC);
            $now = time();
            $role = null;
            if ($grant && $grant['service_client_id'] === $client && $grant['operation'] === $request['operation']
                && $grant['school_code'] === $request['school_code'] && (int) $grant['version'] === $request['grant_version']
                && $grant['revoked_at'] === null && (int) $grant['expiry'] > $now) {
                if ('school_'.$grant['current_school_code'] === $grant['school_code']
                    && $grant['school_status'] === 'active' && $grant['user_status'] === 'active'
                    && $grant['actor_sub'] !== '' && $grant['identity_issuer'] === self::issuer()
                    && $grant['actor_sub'] === $grant['identity_subject']) {
                    $role = self::currentRole($db, $grant);
                }
                if ($role === null) {
                    $revoke = $db->prepare('UPDATE school_authority_grants SET revoked_at=UTC_TIMESTAMP()
                        WHERE workload_id=? AND grant_id=? AND version=? AND operation=? AND revoked_at IS NULL');
                    $revoke->execute([self::WORKLOAD, $request['grant_id'], $request['grant_version'], $request['operation']]);
                }
            }
            // A unique request ID also reserves the response before returning any approval.
            $receipt = $db->prepare('INSERT INTO school_authority_receipts
                (workload_id,request_id,school_code,grant_id,grant_version,operation,allowed)
                VALUES (?,?,?,?,?,?,?)');
            $receipt->execute([self::WORKLOAD, $requestId, $request['school_code'], $request['grant_id'],
                $request['grant_version'], $request['operation'], $role === null ? 0 : 1]);
            $db->commit();
        } catch (PDOException $e) {
            $db->rollBack();
            if (($e->errorInfo[1] ?? null) === 1062) {
                return [200, ['allow' => false]];
            }
            throw $e;
        } catch (Throwable $e) {
            $db->rollBack();
            throw $e;
        }
        if ($role === null || (int) $grant['expiry'] <= time()) {
            return [200, ['allow' => false]];
        }
        return [200, $request + [
            'allow' => true,
            'actor' => ['issuer' => self::issuer(), 'account_type' => 'customer', 'sub' => $grant['actor_sub'], 'role' => $role],
            'expires_at' => gmdate('Y-m-d\TH:i:s\Z', min($now + 60, (int) $grant['expiry'])),
        ]];
    }

    public static function currentRole(PDO $db, array $grant, bool $lock = true): ?string
    {
        $suffix = $lock ? ' FOR UPDATE' : '';
        if ((int) $grant['school_id'] === (int) $grant['primary_school_id']) {
            $q = $db->prepare("SELECT r.role_name FROM user_roles ur JOIN roles r ON r.id=ur.role_id
                WHERE ur.user_id=? AND r.role_name IN ('owner','admin') ORDER BY r.role_name DESC LIMIT 1".$suffix);
            $q->execute([$grant['actor_id']]);
        } else {
            $q = $db->prepare("SELECT role_in_school FROM user_school_access WHERE user_id=? AND school_id=?
                AND role_in_school IN ('owner','admin') AND access_level<>'view'
                AND (access_expires_at IS NULL OR access_expires_at>NOW())
                ORDER BY role_in_school DESC LIMIT 1".$suffix);
            $q->execute([$grant['actor_id'], $grant['school_id']]);
        }
        $role = $q->fetchColumn();
        return in_array($role, ['owner', 'admin'], true) ? $role : null;
    }
}
