<?php
declare(strict_types=1);

/**
 * Run by cron every 15 to 30 minutes: `php /path/to/api/prices/cron.php` (the README has the schedule line).
 * Reads the channels and CoinGecko, then saves the state and the published answer in MySQL. `GET /prices` does the same
 * by itself when the answer is old, so the cron job only keeps it fresh when nobody visits; a run is skipped while another holds the lock.
 * Prints nothing and logs nothing.
 */
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/../lib/app.php';
require_once __DIR__ . '/lib.php';

$config = Config::load();
fnx_prices_refresh(
    $config,
    new PdoPricesStore($config->pdo()),
    static fn (string $url): ?string => fnx_fetch_simple($url),
    (int) round(microtime(true) * 1000),
    false,
);
