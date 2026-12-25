<?php
declare(strict_types=1);

/** One answer: a status, headers and a body. Built by handlers, sent once at the end, so tests can read it. */
final class Response
{
    /** @param array<string,string> $headers */
    public function __construct(
        public readonly int $status,
        public readonly array $headers,
        public readonly string $body,
    ) {
    }

    /** `Cache-Control` as the contract states it: `max-age=<seconds>`, or `no-store` for 0. @return array<string,string> */
    public static function cache(int $seconds): array
    {
        return ['Cache-Control' => $seconds > 0 ? 'max-age=' . $seconds : 'no-store'];
    }

    /** @param array<string,mixed> $data @param array<string,string> $headers */
    public static function json(array $data, int $status = 200, array $headers = []): self
    {
        $body = json_encode(
            ['version' => 1] + $data,
            JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION | JSON_THROW_ON_ERROR,
        );
        return self::raw($body, $status, $headers);
    }

    /** A body that is already JSON (a stored answer or snapshot). @param array<string,string> $headers */
    public static function raw(string $json, int $status = 200, array $headers = []): self
    {
        return new self($status, $headers + [
            'Content-Type' => 'application/json; charset=utf-8',
            'X-Content-Type-Options' => 'nosniff',
        ], $json);
    }

    /** `{ "version": 1, "error": "<short code>" }`. @param array<string,string> $headers */
    public static function error(int $status, string $code, array $headers = []): self
    {
        return self::json(['error' => $code], $status, $headers + self::cache(0));
    }

    public static function tooMany(int $retryAfter): self
    {
        return self::error(429, 'too_many_requests', ['Retry-After' => (string) max(1, $retryAfter)]);
    }

    /** @param array<string,string> $headers */
    public function withHeaders(array $headers): self
    {
        return new self($this->status, $this->headers + $headers, $this->body);
    }

    /** The headers as they go out: an answer that names no `Cache-Control` is `no-store`, so the web server adds none of its own. @return array<string,string> */
    public function wireHeaders(): array
    {
        $headers = $this->headers;
        if (!in_array('cache-control', array_map('strtolower', array_keys($headers)), true)) {
            $headers['Cache-Control'] = 'no-store';
        }
        return $headers;
    }

    public function send(): void
    {
        // A compressing output buffer changes the length after `Content-Length` is written.
        if (ini_get('zlib.output_compression')) {
            ini_set('zlib.output_compression', '0');
        }
        http_response_code($this->status);
        foreach ($this->wireHeaders() as $name => $value) {
            header($name . ': ' . $value);
        }
        if ($this->status !== 204 && $this->status !== 304) {
            // Without a length the web server closes the answer only when the script ends, so work after the answer would hold it back.
            header('Content-Length: ' . strlen($this->body));
            echo $this->body;
        }
    }
}
