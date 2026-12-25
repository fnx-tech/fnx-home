<?php
declare(strict_types=1);

/** S4: the title and icon of one public page. Keeps nothing; refuses anything that is not a public web address. */

const FNX_PAGE_MAX_BYTES = 262_144;
const FNX_PAGE_MAX_REDIRECTS = 3;

/** Whether the first `$bits` bits of a packed address equal those of `$prefix` (a packed address of the same length). */
function fnx_in_prefix(string $packed, string $prefix, int $bits): bool
{
    $whole = intdiv($bits, 8);
    if (substr($packed, 0, $whole) !== substr($prefix, 0, $whole)) {
        return false;
    }
    $rest = $bits % 8;
    return $rest === 0 || ((ord($packed[$whole]) ^ ord($prefix[$whole])) & (0xFF << (8 - $rest)) & 0xFF) === 0;
}

/** True for an address anyone on the internet could reach: not private, loopback, link-local, shared, multicast, documentation or reserved. */
function fnx_ip_is_public(string $ip): bool
{
    $packed = inet_pton(trim($ip));
    if ($packed === false) {
        return false;
    }
    if (filter_var(inet_ntop($packed), FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) === false) {
        return false;
    }
    $refused = strlen($packed) === 4
        ? [
            ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
            ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
        ]
        : [
            ['::', 96], ['::ffff:0:0', 96], ['::ffff:0:0:0', 96], ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['100::', 64], ['2001::', 32], ['2001:10::', 28],
            ['2001:db8::', 32], ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['fec0::', 10], ['ff00::', 8],
        ];
    foreach ($refused as [$prefix, $bits]) {
        if (fnx_in_prefix($packed, (string) inet_pton($prefix), $bits)) {
            return false;
        }
    }
    return true;
}

/** Every address a host name points to, A and AAAA. @return string[] */
function fnx_resolve_host(string $host): array
{
    $ips = [];
    foreach (@dns_get_record($host, DNS_A | DNS_AAAA) ?: [] as $record) {
        if (isset($record['ip'])) {
            $ips[] = $record['ip'];
        } elseif (isset($record['ipv6'])) {
            $ips[] = $record['ipv6'];
        }
    }
    return $ips;
}

/**
 * Checks an address a visitor typed. Returns the parts to fetch with and the public addresses its host points to,
 * or a short reason. Every address the host resolves to must be public, and the fetch is pinned to one of them,
 * so the host cannot be changed between the check and the fetch.
 *
 * @param callable(string):string[] $resolve
 * @return array{ok:true,scheme:string,host:string,port:int,url:string,ips:string[]} `url` is the address to fetch, built from the checked parts|array{ok:false,reason:string}
 */
function fnx_guard_url(string $url, callable $resolve): array
{
    $bad = static fn (string $reason): array => ['ok' => false, 'reason' => $reason];
    if ($url === '' || strlen($url) > 2048 || preg_match('~[\x00-\x20\x7f\\\\]~', $url) === 1) {
        return $bad('address');
    }
    $parts = parse_url($url);
    if ($parts === false || !isset($parts['scheme'], $parts['host'])) {
        return $bad('address');
    }
    $scheme = strtolower($parts['scheme']);
    if ($scheme !== 'http' && $scheme !== 'https') {
        return $bad('scheme');
    }
    if (isset($parts['user']) || isset($parts['pass'])) {
        return $bad('credentials');
    }
    $port = $parts['port'] ?? ($scheme === 'https' ? 443 : 80);
    if (!in_array($port, [80, 443], true)) {
        return $bad('port');
    }
    $host = strtolower(trim($parts['host'], '[]'));
    // curl's pinned address (CURLOPT_RESOLVE) does not apply to "host.", so such a host would be looked up again at fetch time.
    if (str_ends_with($host, '.')) {
        return $bad('host');
    }

    if (filter_var($host, FILTER_VALIDATE_IP) !== false) {
        $ips = [$host];
    } else {
        if (
            $host === 'localhost' || !str_contains($host, '.')
            || preg_match('~^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$~', $host) !== 1
            || preg_match('~\.(local|localhost|internal|lan|home|corp|intranet|arpa)$~', $host) === 1
            || preg_match('~^(0x[0-9a-f]+|\d+)(\.(0x[0-9a-f]+|\d+))*$~i', $host) === 1
        ) {
            return $bad('host');
        }
        $ips = $resolve($host);
    }
    if ($ips === []) {
        return $bad('unreachable');
    }
    foreach ($ips as $ip) {
        if (!fnx_ip_is_public($ip)) {
            return $bad('private');
        }
    }
    // The fetched address is built from the parts that were checked, not from the text the visitor or a redirect gave.
    $fetchUrl = $scheme . '://' . (str_contains($host, ':') ? '[' . $host . ']' : $host)
        . (isset($parts['port']) ? ':' . $parts['port'] : '') . ($parts['path'] ?? '/')
        . (isset($parts['query']) ? '?' . $parts['query'] : '');
    return ['ok' => true, 'scheme' => $scheme, 'host' => $host, 'port' => $port, 'url' => $fetchUrl, 'ips' => $ips];
}

/** An address relative to the page it was found on, made absolute. Returns null unless the result is http(s). */
function fnx_resolve_url(string $base, string $ref): ?string
{
    $ref = trim($ref);
    if ($ref === '' || preg_match('~^(javascript|data|file|ftp|blob):~i', $ref) === 1) {
        return null;
    }
    $b = parse_url($base);
    if ($b === false || !isset($b['scheme'], $b['host'])) {
        return null;
    }
    $origin = $b['scheme'] . '://' . $b['host'] . (isset($b['port']) ? ':' . $b['port'] : '');
    if (preg_match('~^https?://~i', $ref) === 1) {
        $result = $ref;
    } elseif (str_starts_with($ref, '//')) {
        $result = $b['scheme'] . ':' . $ref;
    } elseif (str_starts_with($ref, '/')) {
        $result = $origin . $ref;
    } else {
        $dir = preg_replace('~[^/]*$~', '', $b['path'] ?? '/') ?: '/';
        $result = $origin . $dir . $ref;
    }
    $result = (string) preg_replace('~#.*$~', '', $result);
    return preg_match('~^https?://[^\s]+$~i', $result) === 1 && strlen($result) <= 2048 ? $result : null;
}

/** Text from a page with tags removed, entities decoded and white space collapsed. */
function fnx_clean_text(string $text): string
{
    return trim((string) preg_replace('~\s+~u', ' ', html_entity_decode(strip_tags($text), ENT_QUOTES | ENT_HTML5, 'UTF-8')));
}

/** The `content` of the first `<meta>` whose `property` or `name` is one of `$keys` (in that order of preference); attributes in either order, either quote or none. */
function fnx_meta_content(string $head, array $keys): ?string
{
    $found = [];
    if (preg_match_all('~<meta\b(?:[^>"\']|"[^"]*"|\'[^\']*\')*>~i', $head, $tags) > 0) {
        foreach ($tags[0] as $tag) {
            $attrs = [];
            if (preg_match_all('~([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|\'([^\']*)\'|([^\s"\'>]+))~', $tag, $pairs, PREG_SET_ORDER) > 0) {
                foreach ($pairs as $pair) {
                    $name = strtolower($pair[1]);
                    if (!isset($attrs[$name])) {
                        $attrs[$name] = ($pair[2] ?? '') . ($pair[3] ?? '') . ($pair[4] ?? '');
                    }
                }
            }
            $key = strtolower(trim($attrs['property'] ?? ($attrs['name'] ?? '')));
            if (isset($attrs['content']) && in_array($key, $keys, true) && !isset($found[$key])) {
                $found[$key] = $attrs['content'];
            }
        }
    }
    foreach ($keys as $key) {
        if (isset($found[$key]) && fnx_clean_text($found[$key]) !== '') {
            return $found[$key];
        }
    }
    return null;
}

/** The name of a site for its home page: the name the site declares, else the title's first part (skipping a generic word such as "Home") when the title has several and the first has at least 2 characters, else the whole title (possibly empty). */
function fnx_site_name(string $head, string $title): string
{
    $declared = fnx_meta_content($head, ['og:site_name', 'application-name']);
    $declared = $declared === null ? '' : fnx_clean_text($declared);
    if ($declared !== '') {
        return $declared;
    }
    $parts = preg_split('~ - | \| | · | — | – |: ~u', $title) ?: [$title];
    if (count($parts) > 1 && mb_strlen(trim($parts[0])) >= 2) {
        foreach ($parts as $part) {
            $part = trim($part);
            if (mb_strlen($part) >= 2 && !fnx_generic_name($part)) {
                return $part;
            }
        }
    }
    return $title;
}

/** A word a home page title opens with that names no site. */
function fnx_generic_name(string $part): bool
{
    return in_array(mb_strtolower(trim($part, " \t.!")), ['home', 'homepage', 'home page', 'welcome', 'official site', 'الرئيسية', 'الصفحة الرئيسية', 'مرحبا'], true);
}

/** Whether an address is a site's root: no path beyond "/" and no query. */
function fnx_is_home(string $url): bool
{
    $parts = parse_url($url);
    return $parts !== false && in_array($parts['path'] ?? '/', ['', '/'], true) && !isset($parts['query']);
}

/**
 * The title and icon of a page from the start of its HTML. For a site's home page (`$home`) the title is the site's own name:
 * `og:site_name` or `application-name`, else the first part of the page title, skipping a generic word such as "Home".
 *
 * @return array{title?:string,icon?:string}
 */
function fnx_parse_head(string $html, string $pageUrl, ?string $headerCharset = null, bool $home = false): array
{
    $end = stripos($html, '</head>');
    $head = $end === false ? $html : substr($html, 0, $end);

    $charset = $headerCharset;
    if ($charset === null && preg_match('~<meta[^>]+charset\s*=\s*["\']?\s*([A-Za-z0-9_\-]+)~i', $head, $m) === 1) {
        $charset = $m[1];
    }
    if ($charset !== null && !in_array(strtolower($charset), ['utf-8', 'utf8'], true) && function_exists('mb_convert_encoding')) {
        $converted = @mb_convert_encoding($head, 'UTF-8', $charset);
        $head = is_string($converted) ? $converted : $head;
    }
    if (!mb_check_encoding($head, 'UTF-8')) {
        $head = mb_convert_encoding($head, 'UTF-8', 'UTF-8');
    }

    $result = [];
    $raw = preg_match('~<title[^>]*>(.*?)</title>~is', $head, $m) === 1 ? $m[1] : fnx_meta_content($head, ['og:title']);
    $title = fnx_clean_text((string) $raw);
    if ($home) {
        $title = fnx_site_name($head, $title);
    }
    if ($title !== '') {
        $result['title'] = mb_substr($title, 0, 200);
    }

    $best = null;
    $rank = ['icon' => 3, 'shortcut icon' => 3, 'apple-touch-icon' => 2, 'apple-touch-icon-precomposed' => 1];
    if (preg_match_all('~<link\b[^>]*>~i', $head, $links) > 0) {
        foreach ($links[0] as $tag) {
            if (preg_match('~\brel\s*=\s*["\']?([^"\'>]+)~i', $tag, $r) !== 1 || preg_match('~\bhref\s*=\s*["\']([^"\']+)["\']~i', $tag, $h) !== 1) {
                continue;
            }
            $score = $rank[strtolower(trim((string) preg_replace('~\s+~', ' ', $r[1])))] ?? 0;
            $href = fnx_resolve_url($pageUrl, html_entity_decode($h[1], ENT_QUOTES | ENT_HTML5, 'UTF-8'));
            if ($score > 0 && $href !== null && ($best === null || $score > $best[0])) {
                $best = [$score, $href];
            }
        }
    }
    if ($best !== null) {
        $result['icon'] = $best[1];
    }
    return $result;
}

/**
 * The whole job: guard the address, fetch the start of the page (following a few redirects, guarding each hop),
 * read its head. `$fetch(scheme, host, port, ip, url)` returns `{status, type, charset, location, body, tooBig}` or null.
 *
 * @param callable(string):string[] $resolve
 * @param callable(array,string):?array $fetch gets the guard result and the address to fetch
 */
function fnx_page_info(string $url, callable $resolve, callable $fetch): Response
{
    $current = $url;
    for ($hop = 0; $hop <= FNX_PAGE_MAX_REDIRECTS; $hop++) {
        $guard = fnx_guard_url($current, $resolve);
        if (!$guard['ok']) {
            if ($hop === 0) {
                return Response::error($guard['reason'] === 'unreachable' ? 404 : 400, $guard['reason'] === 'unreachable' ? 'unreachable' : 'not_public_address');
            }
            return Response::error(404, 'unreachable');
        }
        $page = $fetch($guard, $guard['url']);
        if ($page === null) {
            return Response::error(404, 'unreachable');
        }
        if ($page['status'] >= 300 && $page['status'] < 400 && ($page['location'] ?? '') !== '') {
            $next = fnx_resolve_url($current, (string) $page['location']);
            if ($next === null) {
                return Response::error(404, 'unreachable');
            }
            $current = $next;
            continue;
        }
        if ($page['status'] < 200 || $page['status'] >= 300) {
            return Response::error(404, 'unreachable');
        }
        $isHtml = preg_match('~html|xml~i', (string) ($page['type'] ?? '')) === 1;
        if (!$isHtml) {
            return Response::json(['url' => $url], 200, Response::cache(86400));
        }
        if (!empty($page['tooBig'])) {
            return Response::error(413, 'too_big');
        }
        return Response::json(['url' => $url] + fnx_parse_head((string) $page['body'], $current, $page['charset'] ?? null, fnx_is_home($url)), 200, Response::cache(86400));
    }
    return Response::error(404, 'unreachable');
}

/**
 * The real fetch: curl pinned to an address the guard checked, no cookies, no automatic redirects, stops reading
 * at the end of the head, and reports `tooBig` when the size cap came first.
 *
 * @param array{scheme:string,host:string,port:int,ips:string[]} $guard
 * @return array{status:int,type:string,charset:?string,location:string,body:string,tooBig:bool}|null
 */
function fnx_curl_fetch(array $guard, string $url): ?array
{
    $curl = curl_init($url);
    if ($curl === false) {
        return null;
    }
    $body = '';
    $tooBig = false;
    $type = '';
    $location = '';
    curl_setopt_array($curl, [
        CURLOPT_RESOLVE => [$guard['host'] . ':' . $guard['port'] . ':' . $guard['ips'][0]],
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
        CURLOPT_CONNECTTIMEOUT => 3,
        CURLOPT_TIMEOUT => 6,
        CURLOPT_ENCODING => '',
        CURLOPT_NOSIGNAL => true,
        CURLOPT_USERAGENT => 'fnx-tools-pageinfo/1.0 (+https://fnx.tools)',
        CURLOPT_HTTPHEADER => ['Accept: text/html,application/xhtml+xml'],
        CURLOPT_HEADERFUNCTION => static function ($handle, string $line) use (&$type, &$location): int {
            if (stripos($line, 'content-type:') === 0) {
                $type = trim(substr($line, 13));
            } elseif (stripos($line, 'location:') === 0) {
                $location = trim(substr($line, 9));
            }
            return strlen($line);
        },
        CURLOPT_WRITEFUNCTION => static function ($handle, string $chunk) use (&$body, &$tooBig): int {
            $body .= $chunk;
            if (stripos($body, '</head>') !== false) {
                return 0;
            }
            if (strlen($body) > FNX_PAGE_MAX_BYTES) {
                $tooBig = true;
                return 0;
            }
            return strlen($chunk);
        },
    ]);
    curl_exec($curl);
    $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    curl_close($curl);
    if ($status === 0) {
        return null;
    }
    $charset = preg_match('~charset\s*=\s*["\']?([A-Za-z0-9_\-]+)~i', $type, $m) === 1 ? $m[1] : null;
    return ['status' => $status, 'type' => $type, 'charset' => $charset, 'location' => $location, 'body' => $body, 'tooBig' => $tooBig];
}
