<?php
declare(strict_types=1);

/** GET /prices: serves the stored answer, and refreshes it after the response when it is old. Reads nothing from the visitor. */
require_once __DIR__ . '/../lib/app.php';
require_once __DIR__ . '/lib.php';

fnx_run(static fn (Config $config, Request $request): Response => fnx_prices_serve(
    $config,
    $request,
    new PdoPricesStore($config->pdo()),
    static fn (string $url): ?string => fnx_fetch_simple($url),
    (int) round(microtime(true) * 1000),
    static fn (callable $refresh) => fnx_after_response($refresh),
));
