<?php
declare(strict_types=1);

/**
 * A plain GET of a fixed, trusted address (a channel page, CoinGecko). No cookies, no redirects, a size cap.
 * Returns the body, or null on any failure. Callers take this as a callable so tests can stub it.
 */
function fnx_fetch_simple(string $url, int $timeout = 10, int $maxBytes = 3_000_000): ?string
{
    $curl = curl_init($url);
    if ($curl === false) {
        return null;
    }
    $body = '';
    curl_setopt_array($curl, [
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => $timeout,
        CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
        CURLOPT_ENCODING => '',
        CURLOPT_USERAGENT => 'fnx-tools-server/1.0 (+https://fnx.tools)',
        CURLOPT_HTTPHEADER => ['Accept: text/html,application/json'],
        CURLOPT_WRITEFUNCTION => static function ($handle, string $chunk) use (&$body, $maxBytes): int {
            $body .= $chunk;
            return strlen($body) > $maxBytes ? 0 : strlen($chunk);
        },
    ]);
    $ok = curl_exec($curl);
    $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    curl_close($curl);
    return $ok !== false && $status === 200 ? $body : null;
}
