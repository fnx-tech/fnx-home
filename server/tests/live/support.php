<?php
declare(strict_types=1);

require_once __DIR__ . '/../../lib/app.php';
require_once __DIR__ . '/../../prices/lib.php';
require_once __DIR__ . '/../../backup/lib.php';
require_once __DIR__ . '/../../admin/lib.php';
require_once __DIR__ . '/../../visitor/lib.php';
require_once __DIR__ . '/../../page-info/lib.php';

const FNX_LIVE_TABLES = [
    'dbip_city', 'dbip_asn', 'backup_accounts', 'backup_codes', 'backup_sessions', 'backup_snapshots', 'prices_latest',
    'prices_coins', 'prices_history', 'prices_published', 'rate_limits', 'admin_codes', 'admin_sessions', 'prices_cron_runs',
];

/** A connection built the way `Config::pdo()` builds it. */
function live_pdo(): PDO
{
    return live_config()->pdo();
}

function live_config(array $more = []): Config
{
    return new Config($more + [
        'secret' => 'live-test-secret-live-test-secret-0123456789',
        'db' => ['dsn' => (string) getenv('FNX_TEST_DB_DSN'), 'user' => (string) getenv('FNX_TEST_DB_USER'), 'pass' => (string) getenv('FNX_TEST_DB_PASS')],
    ]);
}

/** Drops every table and loads schema.sql once. */
function live_reset_schema(): void
{
    $pdo = new PDO((string) getenv('FNX_TEST_DB_DSN'), (string) getenv('FNX_TEST_DB_USER'), (string) getenv('FNX_TEST_DB_PASS'), [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    foreach (FNX_LIVE_TABLES as $table) {
        $pdo->exec('DROP TABLE IF EXISTS ' . $table);
    }
    $pdo->exec((string) file_get_contents(__DIR__ . '/../../schema.sql'));
}

function live_empty_tables(): void
{
    $pdo = live_pdo();
    foreach (FNX_LIVE_TABLES as $table) {
        $pdo->exec('DELETE FROM ' . $table);
    }
}

/**
 * Runs `worker.php <job> <json args>` as one child process per entry, all released at the same moment, and returns their decoded answers.
 *
 * @param array<int,array<string,mixed>> $jobs each with a `job` name
 * @return array<int,mixed>
 */
function live_parallel(array $jobs, string $phpOptions = ''): array
{
    $start = microtime(true) + 0.6;
    $processes = [];
    foreach ($jobs as $index => $args) {
        $command = 'php ' . $phpOptions . ' ' . escapeshellarg(__DIR__ . '/worker.php') . ' ' . escapeshellarg((string) $start)
            . ' ' . escapeshellarg(json_encode($args, JSON_THROW_ON_ERROR));
        $process = proc_open($command, [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
        $processes[$index] = [$process, $pipes];
    }
    $results = [];
    foreach ($processes as $index => [$process, $pipes]) {
        $out = (string) stream_get_contents($pipes[1]);
        $err = (string) stream_get_contents($pipes[2]);
        proc_close($process);
        $decoded = json_decode($out, true);
        if (!is_array($decoded) || !array_key_exists('result', $decoded)) {
            throw new RuntimeException('worker ' . $index . ' failed: ' . trim($out . ' ' . $err));
        }
        $results[$index] = $decoded;
    }
    return $results;
}

/** Plain HTTP call with curl; returns status, headers (lower-case names, last value wins) and body. */
function live_http(string $method, string $url, array $headers = [], ?string $body = null, int $timeout = 60): array
{
    $curl = curl_init($url);
    $responseHeaders = [];
    $options = [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => $timeout,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_HEADERFUNCTION => static function ($h, string $line) use (&$responseHeaders): int {
            if (str_contains($line, ':')) {
                [$name, $value] = explode(':', $line, 2);
                $responseHeaders[strtolower(trim($name))][] = trim($value);
            }
            return strlen($line);
        },
    ];
    if ($body !== null) {
        $options[CURLOPT_POSTFIELDS] = $body;
    }
    curl_setopt_array($curl, $options);
    $text = curl_exec($curl);
    if ($text === false) {
        $error = curl_error($curl);
        curl_close($curl);
        throw new RuntimeException('http failed: ' . $error);
    }
    $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    curl_close($curl);
    return ['status' => $status, 'headers' => $responseHeaders, 'body' => (string) $text];
}
