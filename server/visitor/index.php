<?php
declare(strict_types=1);

/**
 * GET /visitor. Serve this endpoint on two host names (ipv4.fnx.tools with only an A record, ipv6.fnx.tools with
 * only AAAA), so the page can ask both. Keeps nothing and writes no log; with a database it limits each network (`visitor.limit`, 600 per 10 minutes).
 */
require_once __DIR__ . '/../lib/app.php';
require_once __DIR__ . '/lib.php';

fnx_run(static function (Config $config, Request $request): Response {
    if (($wrong = fnx_only($request, 'GET')) !== null) {
        return $wrong;
    }
    if ($config->get('db.dsn') !== null) {
        $limited = fnx_rate_guard($config, $request, 'visitor', 'visitor', 600, 600);
        if ($limited !== null) {
            return $limited;
        }
    }
    $geo = null;
    if ($config->get('db.dsn') !== null) {
        try {
            $geo = new PdoGeoLookup($config->pdo());
        } catch (Throwable) {
            $geo = null;
        }
    }
    return fnx_visitor_answer($request, $geo);
});
