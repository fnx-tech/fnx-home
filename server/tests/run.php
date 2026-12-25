<?php
declare(strict_types=1);

/**
 * Plain-PHP test runner, no Composer: `php tests/run.php [filter]`.
 * Every `tests/*Test.php` file calls `test('name', fn () => ...)`; a filter keeps only names containing it.
 */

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
    ok(str_contains($haystack, $needle), 'expected to find ' . var_export($needle, true) . ' in ' . var_export(substr($haystack, 0, 200), true));
}

/** @return array<string,mixed> */
function body(Response $response): array
{
    $data = json_decode($response->body, true, 64, JSON_THROW_ON_ERROR);
    return is_array($data) ? $data : [];
}

/** A temp folder removed when the test process ends. */
function temp_dir(): string
{
    static $made = [];
    $dir = sys_get_temp_dir() . '/fnx-test-' . bin2hex(random_bytes(6));
    mkdir($dir, 0700, true);
    $made[] = $dir;
    register_shutdown_function(static function () use ($dir): void {
        foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST) as $item) {
            $item->isDir() ? @rmdir($item->getPathname()) : @unlink($item->getPathname());
        }
        @rmdir($dir);
    });
    return $dir;
}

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
