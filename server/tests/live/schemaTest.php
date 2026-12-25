<?php
declare(strict_types=1);

test('live schema: schema.sql loads on an empty database and again on top of itself', function () {
    live_reset_schema();
    $pdo = new PDO((string) getenv('FNX_TEST_DB_DSN'), (string) getenv('FNX_TEST_DB_USER'), (string) getenv('FNX_TEST_DB_PASS'), [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    $tables = static fn (): array => $pdo->query('SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE() ORDER BY table_name')->fetchAll(PDO::FETCH_COLUMN);
    $first = $tables();
    $expected = FNX_LIVE_TABLES;
    sort($expected);
    eq($expected, array_map('strtolower', $first), 'every table the code reads is made');
    $pdo->exec('INSERT INTO rate_limits (key_hash, hits, expires_at) VALUES (' . $pdo->quote(str_repeat('a', 64)) . ', 1, 1)');
    $pdo->exec((string) file_get_contents(__DIR__ . '/../../schema.sql'));
    eq($first, $tables(), 'a second load changes no table');
    eq(1, (int) $pdo->query('SELECT COUNT(*) FROM rate_limits')->fetchColumn(), 'a second load keeps the rows');
});
