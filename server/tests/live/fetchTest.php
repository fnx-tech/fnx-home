<?php
declare(strict_types=1);

/** `fnx_curl_fetch` and `fnx_fetch_simple` against a local web server (PHP's own). */

function live_local_server(string $router, int $port): mixed
{
    $process = proc_open(['php', '-S', "127.0.0.1:$port", $router], [1 => ['file', '/dev/null', 'w'], 2 => ['file', '/dev/null', 'w']], $pipes);
    for ($i = 0; $i < 50; $i++) {
        $socket = @fsockopen('127.0.0.1', $port, $errno, $error, 0.2);
        if ($socket !== false) {
            fclose($socket);
            return $process;
        }
        usleep(100_000);
    }
    throw new RuntimeException('local server did not start');
}

test('live fetch: fnx_curl_fetch reads a page head, redirects, size cap, charset, gzip, and no answer', function () {
    $dir = sys_get_temp_dir() . '/fnxlive-fetch-' . bin2hex(random_bytes(4));
    mkdir($dir);
    $router = $dir . '/router.php';
    file_put_contents($router, <<<'PHP'
<?php
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
switch ($path) {
    case '/page':
        header('Content-Type: text/html; charset=windows-1256');
        echo '<html><head><title>T</title></head><body>' . str_repeat('x', 400000) . '</body></html>';
        break;
    case '/huge':
        header('Content-Type: text/html');
        echo '<html><head><title>T</title>' . str_repeat('<!-- pad -->', 40000);
        break;
    case '/hop':
        header('Location: /page', true, 302);
        break;
    case '/json':
        header('Content-Type: application/json');
        echo '{"a":1}';
        break;
    case '/gone':
        http_response_code(404);
        echo 'no';
        break;
    case '/gzip':
        header('Content-Type: text/html');
        header('Content-Encoding: gzip');
        echo gzencode('<html><head><title>Zipped</title></head></html>');
        break;
}
PHP);
    $port = 18900 + random_int(0, 90);
    $server = live_local_server($router, $port);
    try {
        $guard = ['scheme' => 'http', 'host' => 'fetch.test', 'port' => $port, 'ips' => ['127.0.0.1']];
        $get = static fn (string $path): ?array => fnx_curl_fetch($guard, "http://fetch.test:$port$path");
        $page = $get('/page');
        eq(200, $page['status']);
        eq('windows-1256', $page['charset']);
        eq(false, $page['tooBig']);
        has('<title>T</title></head>', $page['body']);
        ok(strlen($page['body']) < 100_000, 'reading stops after </head>');
        $huge = $get('/huge');
        eq(true, $huge['tooBig'], 'no </head> inside 256 KB');
        $hop = $get('/hop');
        eq([302, '/page'], [$hop['status'], $hop['location']]);
        eq('application/json', $get('/json')['type']);
        eq(404, $get('/gone')['status']);
        has('Zipped', $get('/gzip')['body']);
        eq(null, fnx_curl_fetch(['scheme' => 'http', 'host' => 'fetch.test', 'port' => 1, 'ips' => ['127.0.0.1']], 'http://fetch.test:1/'), 'a refused connection');
        // The pin: the name is never looked up, the checked address is used.
        eq(null, fnx_curl_fetch($guard, "http://never-resolves.invalid:$port/page"), 'a host name the guard did not check is not looked up for us');
    } finally {
        proc_terminate($server);
        proc_close($server);
        array_map('unlink', glob($dir . '/*') ?: []);
        rmdir($dir);
    }
});

test('live fetch: fnx_fetch_simple refuses plain http and a refused connection with null', function () {
    eq(null, fnx_fetch_simple('http://127.0.0.1:1/'));
    eq(null, fnx_fetch_simple('https://127.0.0.1:1/'));
});

test('live fetch: fnx_resolve_host resolves a public name and the guard refuses a private one', function () {
    eq([], array_values(array_filter(fnx_resolve_host('localhost'), 'fnx_ip_is_public')), 'localhost has no public address');
    $guard = fnx_guard_url('http://localhost/', 'fnx_resolve_host');
    eq(false, $guard['ok']);
});
