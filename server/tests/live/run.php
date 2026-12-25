<?php
declare(strict_types=1);

/**
 * Tests against a real MySQL (and, with FNX_TEST_HTTP_BASE, a real web server): `php tests/live/run.php [filter]`.
 *
 * FNX_TEST_DB_DSN, FNX_TEST_DB_USER, FNX_TEST_DB_PASS: a throwaway database whose name contains "test"; its tables are dropped and rebuilt.
 * FNX_TEST_HTTP_BASE: the address of a deployed copy of this folder, such as http://127.0.0.1:18080/api (HTTP tests only).
 * FNX_TEST_MAIL_DIR: the folder where that server's `sendmail_path` drops every mail as a file.
 * FNX_TEST_HTTP_DATA_DIR: the deployed copy's data folder as seen from this machine (a mount), for the data-folder checks.
 * FNX_TEST_HTTP_CONTAINER: the container that runs the web server, for `docker exec` checks.
 */

$dsn = getenv('FNX_TEST_DB_DSN');
$user = getenv('FNX_TEST_DB_USER');
$pass = getenv('FNX_TEST_DB_PASS');
if (!is_string($dsn) || $dsn === '' || !is_string($user) || !is_string($pass)) {
    echo "SKIPPED live tests: set FNX_TEST_DB_DSN, FNX_TEST_DB_USER and FNX_TEST_DB_PASS to run them.\n";
    exit(0);
}
if (preg_match('~dbname=([^;]*)~', $dsn, $m) !== 1 || !str_contains(strtolower($m[1]), 'test')) {
    fwrite(STDERR, "REFUSED: the database name in FNX_TEST_DB_DSN must contain \"test\"; its tables are dropped.\n");
    exit(2);
}

error_reporting(E_ALL);
set_error_handler(static function (int $no, string $message, string $file, int $line): bool {
    if ((error_reporting() & $no) === 0) {
        return false;
    }
    throw new ErrorException($message, 0, $no, $file, $line);
});

$GLOBALS['fnx_tests'] = [];

function test(string $name, callable $body): void
{
    $GLOBALS['fnx_tests'][] = [$name, $body];
}

function eq(mixed $expected, mixed $actual, string $note = ''): void
{
    if ($expected !== $actual) {
        throw new AssertionError(
            ($note !== '' ? $note . ': ' : '') . 'expected ' . var_export($expected, true) . ', got ' . var_export($actual, true),
        );
    }
}

function ok(bool $condition, string $note = 'condition is false'): void
{
    if (!$condition) {
        throw new AssertionError($note);
    }
}

function has(string $needle, string $haystack): void
{
    ok(str_contains($haystack, $needle), 'expected to find ' . var_export($needle, true) . ' in ' . var_export(substr($haystack, 0, 300), true));
}

require_once __DIR__ . '/support.php';

foreach (glob(__DIR__ . '/*Test.php') ?: [] as $file) {
    require $file;
}

$filter = $argv[1] ?? '';
$passed = 0;
$failed = 0;
foreach ($GLOBALS['fnx_tests'] as [$name, $body]) {
    if ($filter !== '' && !str_contains($name, $filter)) {
        continue;
    }
    try {
        $body();
        $passed++;
    } catch (Throwable $error) {
        $failed++;
        echo "FAIL  $name\n      " . $error->getMessage() . ' (' . basename($error->getFile()) . ':' . $error->getLine() . ")\n";
    }
}
echo ($failed === 0 ? 'OK' : 'FAILED') . ": $passed passed, $failed failed\n";
exit($failed === 0 ? 0 : 1);
