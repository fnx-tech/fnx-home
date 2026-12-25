<?php
declare(strict_types=1);

/** GET /page-info?url=<address>. Rate limited by a hashed address that expires; the address asked about is never kept. */
require_once __DIR__ . '/../lib/app.php';
require_once __DIR__ . '/lib.php';

fnx_run(static function (Config $config, Request $request): Response {
    if (($wrong = fnx_only($request, 'GET')) !== null) {
        return $wrong;
    }
    $limited = fnx_rate_guard($config, $request, 'page-info', 'page_info', 30, 600);
    if ($limited !== null) {
        return $limited;
    }
    $url = $request->query['url'] ?? '';
    if ($url === '') {
        return Response::error(400, 'bad_request');
    }
    return fnx_page_info($url, 'fnx_resolve_host', 'fnx_curl_fetch');
});
