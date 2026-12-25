<?php
declare(strict_types=1);

require_once __DIR__ . '/response.php';

/**
 * Only the one allowed origin may read an answer. The client sends no cookies, so
 * `Access-Control-Allow-Credentials` is never set.
 *
 * @return array<string,string>
 */
function fnx_cors_headers(?string $origin, string $allowed): array
{
    $headers = ['Vary' => 'Origin'];
    if ($origin !== null && $origin === $allowed) {
        $headers['Access-Control-Allow-Origin'] = $allowed;
        $headers['Access-Control-Expose-Headers'] = 'Retry-After, ETag';
    }
    return $headers;
}

/** The answer to an OPTIONS request. A foreign origin gets no allow headers, so its browser refuses. */
function fnx_preflight(?string $origin, string $allowed): Response
{
    $headers = fnx_cors_headers($origin, $allowed);
    if (isset($headers['Access-Control-Allow-Origin'])) {
        $headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS';
        $headers['Access-Control-Allow-Headers'] = 'Authorization, Content-Type, If-None-Match';
        $headers['Access-Control-Max-Age'] = '86400';
    }
    return new Response(204, $headers, '');
}
