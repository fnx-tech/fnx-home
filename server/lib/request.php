<?php
declare(strict_types=1);

require_once __DIR__ . '/cloudflare.php';

/** What the endpoint reads of one call. The visitor's address is read only when `ip()` is called. */
final class Request
{
    /**
     * @param array<string,string> $query
     * @param array<string,string> $headers lower-case names
     * @param array<string,mixed>  $server
     */
    public function __construct(
        public readonly string $method,
        public readonly string $path,
        public readonly array $query,
        private readonly array $headers,
        public readonly string $body,
        public readonly bool $bodyTooBig = false,
        private readonly array $server = [],
        private readonly bool $behindCloudflare = false,
    ) {
    }

    /** With `$deferBody` the body is left unread (empty) until `withBody(Request::readBody(...))`; only a too-big Content-Length is noted. */
    public static function fromGlobals(string $basePath, int $maxBody, bool $behindCloudflare = false, bool $deferBody = false): self
    {
        $headers = [];
        foreach ($_SERVER as $key => $value) {
            if (is_string($value) && str_starts_with($key, 'HTTP_')) {
                $headers[strtolower(str_replace('_', '-', substr($key, 5)))] = $value;
            }
        }
        if (isset($_SERVER['CONTENT_TYPE']) && is_string($_SERVER['CONTENT_TYPE'])) {
            $headers['content-type'] = $_SERVER['CONTENT_TYPE'];
        }
        // Some Apache set-ups hide Authorization from PHP; .htaccess copies it into one of these.
        $auth = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? null;
        if (is_string($auth)) {
            $headers['authorization'] = $auth;
        }

        $path = (string) parse_url((string) ($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH);
        if ($basePath !== '' && str_starts_with($path, $basePath)) {
            $path = substr($path, strlen($basePath));
        }
        $path = '/' . trim($path, '/');

        $body = '';
        $tooBig = (int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > $maxBody;
        if (!$tooBig && !$deferBody) {
            [$body, $tooBig] = self::readBody((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'), $maxBody);
        }

        $query = [];
        foreach ($_GET as $key => $value) {
            if (is_string($value)) {
                $query[(string) $key] = $value;
            }
        }
        return new self((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'), $path, $query, $headers, $body, $tooBig, $_SERVER, $behindCloudflare);
    }

    /** @return array{0:string,1:bool} the body of a POST, PUT or DELETE (read from the input stream) and whether it is over the limit */
    public static function readBody(string $method, int $maxBody): array
    {
        if (!in_array($method, ['POST', 'PUT', 'DELETE'], true)) {
            return ['', false];
        }
        $body = (string) stream_get_contents(fopen('php://input', 'rb'), $maxBody + 1);
        return strlen($body) > $maxBody ? ['', true] : [$body, false];
    }

    public function withBody(string $body, bool $tooBig): self
    {
        return new self($this->method, $this->path, $this->query, $this->headers, $body, $tooBig, $this->server, $this->behindCloudflare);
    }

    public function header(string $name): ?string
    {
        return $this->headers[strtolower($name)] ?? null;
    }

    public function origin(): ?string
    {
        return $this->header('origin');
    }

    public function bearer(): ?string
    {
        $value = $this->header('authorization');
        if ($value !== null && preg_match('/^Bearer\s+([A-Za-z0-9_\-]{20,200})$/', $value, $m) === 1) {
            return $m[1];
        }
        return null;
    }

    /**
     * The caller's address, as plain IPv4 or IPv6 text; IPv4-in-IPv6 becomes IPv4. Null when unreadable.
     * `CF-Connecting-IP` counts only when REMOTE_ADDR is a Cloudflare address; any other header is ignored.
     */
    public function ip(): ?string
    {
        $raw = $this->server['REMOTE_ADDR'] ?? null;
        $remote = is_string($raw) ? fnx_normalize_ip($raw) : null;
        if ($this->behindCloudflare && $remote !== null && fnx_ip_in_ranges($remote, fnx_cloudflare_ranges())) {
            $visitor = $this->header('cf-connecting-ip');
            $visitor = $visitor === null ? null : fnx_normalize_ip($visitor);
            if ($visitor !== null) {
                return $visitor;
            }
        }
        return $remote;
    }

    /** What a rate limit counts as one caller: the whole address for IPv4, the /64 network for IPv6. Null when unreadable. */
    public function network(): ?string
    {
        $ip = $this->ip();
        return $ip === null ? null : fnx_network($ip);
    }
}

/** An IPv4 address as it is; an IPv6 address as its first 64 bits, since one home line holds the whole /64. */
function fnx_network(string $ip): ?string
{
    $packed = inet_pton($ip);
    if ($packed === false) {
        return null;
    }
    if (strlen($packed) === 4) {
        return $ip;
    }
    $network = inet_ntop(substr($packed, 0, 8) . str_repeat("\0", 8));
    return $network === false ? null : $network . '/64';
}

function fnx_normalize_ip(string $ip): ?string
{
    $ip = trim($ip);
    if (filter_var($ip, FILTER_VALIDATE_IP) === false) {
        return null;
    }
    $packed = inet_pton($ip);
    if ($packed !== false && strlen($packed) === 16 && str_starts_with($packed, str_repeat("\0", 10) . "\xff\xff")) {
        $v4 = inet_ntop(substr($packed, 12));
        return $v4 === false ? null : $v4;
    }
    return $ip;
}
