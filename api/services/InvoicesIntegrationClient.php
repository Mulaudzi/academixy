<?php
declare(strict_types=1);

final class InvoicesIntegrationException extends RuntimeException
{
    public function __construct(string $message, public readonly int $httpStatus = 503)
    {
        parent::__construct($message);
    }
}

/** Server-only client for Invoices external connection API v0.2.0. */
final class InvoicesIntegrationClient
{
    private string $baseUrl;
    private string $clientId;
    private string $clientSecret;
    private bool $loopback;
    private ?Closure $transport;

    public function __construct(?string $baseUrl = null, ?string $clientId = null, ?string $clientSecret = null, ?Closure $transport = null)
    {
        $this->baseUrl = rtrim($baseUrl ?? (string)(getenv('INVOICES_INTEGRATION_BASE_URL') ?: ''), '/');
        $this->clientId = $clientId ?? (string)(getenv('INVOICES_INTEGRATION_CLIENT_ID') ?: '');
        $this->clientSecret = $clientSecret ?? (string)(getenv('INVOICES_INTEGRATION_CLIENT_SECRET') ?: '');
        if ($this->baseUrl === '' || $this->clientId === '' || $this->clientSecret === '') {
            throw new RuntimeException('Invoices integration credentials are incomplete.');
        }
        $parts = parse_url($this->baseUrl);
        $this->loopback = getenv('APP_ENV') === 'local' && in_array($parts['host'] ?? '', ['127.0.0.1', 'localhost', '::1'], true);
        $localHttp = $this->loopback && ($parts['scheme'] ?? '') === 'http';
        if (($parts['scheme'] ?? '') !== 'https' && !$localHttp) throw new RuntimeException('Invoices integration base URL must use HTTPS.');
        $this->transport = $transport;
    }

    public function start(array $payload, string $idempotencyKey): array
    {
        return $this->request('POST', '/external/v1/authorization-requests', $payload, '', ['Idempotency-Key: '.$idempotencyKey]);
    }

    public function exchange(array $payload): array
    {
        return $this->request('POST', '/external/v1/token', $payload);
    }

    public function profile(string $token): array
    {
        return $this->request('GET', '/external/v1/profile', null, $token);
    }

    public function documents(string $token, string $cursor = '', int $limit = 50): array
    {
        if ($limit < 1 || $limit > 100 || strlen($cursor) > 577 || preg_match('/[\x00-\x1F\x7F]/', $cursor)) throw new InvalidArgumentException('Invalid document pagination.');
        $query = http_build_query(array_filter(['cursor'=>$cursor,'limit'=>$limit],fn($value)=>$value!==''), '', '&', PHP_QUERY_RFC3986);
        return $this->request('GET', '/external/v1/documents?'.$query, null, $token);
    }

    public function introspect(string $token): array
    {
        return $this->request('POST', '/external/v1/introspect', ['token'=>$token]);
    }

    public function revoke(string $token): array
    {
        return $this->request('POST', '/external/v1/revoke', ['token'=>$token]);
    }

    private function request(string $method, string $path, ?array $payload = null, string $bearer = '', array $extraHeaders = []): array
    {
        $headers = array_merge(['Accept: application/json'], $extraHeaders);
        if ($bearer !== '') {
            if (!preg_match('/^inv_token_[A-Za-z0-9_-]{43}$/', $bearer)) throw new InvalidArgumentException('Invalid delegated token format.');
            $headers[] = 'Authorization: Bearer '.$bearer;
        } else {
            $headers[] = 'Authorization: Basic '.base64_encode($this->clientId.':'.$this->clientSecret);
        }
        if ($payload !== null) {
            $headers[] = 'Content-Type: application/json';
            $body = json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        } else $body = null;
        if ($this->transport !== null) {
            $response = ($this->transport)($method, $this->baseUrl.$path, $headers, $body);
            if (!is_array($response) || !isset($response['status']) || !array_key_exists('body',$response)) throw new InvoicesIntegrationException('Invoices test transport returned an invalid response.');
            $status=(int)$response['status'];$raw=(string)$response['body'];
            return $this->decodeResponse($status,$raw);
        }
        $curl = curl_init($this->baseUrl.$path);
        if ($curl === false) throw new InvoicesIntegrationException('Invoices provider is unavailable.');
        curl_setopt_array($curl, [
            CURLOPT_RETURNTRANSFER=>true,
            CURLOPT_CUSTOMREQUEST=>$method,
            CURLOPT_HTTPHEADER=>$headers,
            CURLOPT_TIMEOUT=>15,
            CURLOPT_CONNECTTIMEOUT=>5,
            CURLOPT_SSL_VERIFYPEER=>true,
            CURLOPT_SSL_VERIFYHOST=>2,
            CURLOPT_POSTFIELDS=>$body,
        ]);
        if ($this->loopback) curl_setopt($curl, CURLOPT_NOPROXY, '*');
        $raw = curl_exec($curl);
        $status = (int)curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        $error = curl_error($curl);
        curl_close($curl);
        if (!is_string($raw)) throw new InvoicesIntegrationException('Invoices provider request failed'.($error !== '' ? ': '.$error : '.'));
        return $this->decodeResponse($status,$raw);
    }

    private function decodeResponse(int $status,string $raw): array
    {
        $data = json_decode($raw, true);
        if (!is_array($data)) throw new InvoicesIntegrationException('Invoices provider returned an invalid response.');
        if ($status !== 200) {
            $safeStatus = in_array($status, [400,401,403,404,409,410,422,429,503], true) ? $status : 503;
            throw new InvoicesIntegrationException('Invoices provider refused the request.', $safeStatus);
        }
        return $data;
    }
}
