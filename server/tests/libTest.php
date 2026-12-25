<?php
declare(strict_types=1);

require_once __DIR__ . '/../lib/app.php';

function make_config(array $extra = []): Config
{
    return new Config($extra + ['origin' => 'https://fnx.tools', 'secret' => 'test-secret']);
}

function make_request(string $method = 'GET', string $path = '/', array $headers = [], string $body = '', array $query = [], array $server = []): Request
{
    return new Request($method, $path, $query, array_change_key_case($headers, CASE_LOWER), $body, false, $server + ['REMOTE_ADDR' => '203.0.113.7']);
}

// Helpers

test('json answers carry version 1 first and the JSON type', function () {
    $r = Response::json(['ok' => true]);
    eq(200, $r->status);
    eq('{"version":1,"ok":true}', $r->body);
    has('application/json', $r->headers['Content-Type']);
    eq('nosniff', $r->headers['X-Content-Type-Options']);
});

test('errors are a status and { version, error }', function () {
    $r = Response::error(404, 'not_found');
    eq(404, $r->status);
    eq(['version' => 1, 'error' => 'not_found'], body($r));
    eq('no-store', $r->headers['Cache-Control']);
});

test('an answer with no Cache-Control goes out no-store, and one with its own keeps only that', function () {
    $plain = new Response(200, ['Content-Type' => 'text/plain'], '');
    eq('no-store', $plain->wireHeaders()['Cache-Control']);
    $own = Response::raw('{}', 200, Response::cache(900));
    eq('max-age=900', $own->wireHeaders()['Cache-Control']);
    $lower = new Response(200, ['cache-control' => 'max-age=5'], '');
    eq(['cache-control' => 'max-age=5'], $lower->wireHeaders());
    $names = array_map('strtolower', array_keys(Response::error(500, 'x')->wireHeaders()));
    eq(1, count(array_keys($names, 'cache-control', true)));
});

test('429 carries Retry-After in seconds', function () {
    eq('30', Response::tooMany(30)->headers['Retry-After']);
    eq('1', Response::tooMany(0)->headers['Retry-After']);
});

test('cache header: max-age, or no-store for 0', function () {
    eq('max-age=900', Response::cache(900)['Cache-Control']);
    eq('no-store', Response::cache(0)['Cache-Control']);
});

test('no JSON answer sets a cookie (the admin page is the one that does)', function () {
    foreach ([Response::json([]), Response::error(500, 'x'), Response::tooMany(5)] as $r) {
        ok(!array_key_exists('Set-Cookie', $r->headers));
    }
});

test('Response::send switches zlib output compression off before it writes Content-Length', function () {
    $script = 'require $argv[1]; ob_start(); Response::json([])->send(); ob_end_clean(); echo ini_get("zlib.output_compression");';
    $run = static fn (string $on): string => (string) shell_exec(escapeshellarg(PHP_BINARY) . ' -d zlib.output_compression=' . $on . ' -r ' . escapeshellarg($script) . ' ' . escapeshellarg(__DIR__ . '/../lib/app.php'));
    eq('0', $run('1'), 'switched off');
    eq('0', $run('0'));
});

function litespeed_finish_request(): void
{
    $GLOBALS['fnx_litespeed_finished'] = true;
}

test('fnx_finish_request closes the connection through LiteSpeed when PHP-FPM is not there', function () {
    if (function_exists('fastcgi_finish_request')) {
        return;
    }
    $GLOBALS['fnx_litespeed_finished'] = false;
    eq(true, fnx_finish_request());
    eq(true, $GLOBALS['fnx_litespeed_finished']);
});

test('the network of a caller: IPv4 whole, IPv6 its /64, IPv4-in-IPv6 as IPv4', function () {
    eq('203.0.113.7', make_request()->network());
    eq('203.0.113.9', make_request(server: ['REMOTE_ADDR' => '::ffff:203.0.113.9'])->network());
    $a = make_request(server: ['REMOTE_ADDR' => '2001:db8:1:2:aaaa:bbbb:cccc:dddd'])->network();
    eq('2001:db8:1:2::/64', $a);
    eq($a, make_request(server: ['REMOTE_ADDR' => '2001:db8:1:2::1'])->network());
    ok($a !== make_request(server: ['REMOTE_ADDR' => '2001:db8:1:3::1'])->network(), 'next /64 is another caller');
    eq(null, make_request(server: ['REMOTE_ADDR' => 'nonsense'])->network());
    eq('2001:db8::7', make_request(server: ['REMOTE_ADDR' => '2001:db8::7'])->ip(), 'the visitor page still shows the whole address');
});

test('the caller address reads REMOTE_ADDR and turns IPv4-in-IPv6 into IPv4', function () {
    eq('203.0.113.7', make_request()->ip());
    eq('203.0.113.9', make_request(server: ['REMOTE_ADDR' => '::ffff:203.0.113.9'])->ip());
    eq('2001:db8::7', make_request(server: ['REMOTE_ADDR' => '2001:db8::7'])->ip());
    eq(null, make_request(server: ['REMOTE_ADDR' => 'nonsense'])->ip());
});

function cf_request(string $remote, ?string $cfHeader, bool $behind = true, ?string $forwarded = null): Request
{
    $headers = array_filter(['cf-connecting-ip' => $cfHeader, 'x-forwarded-for' => $forwarded], static fn (?string $v): bool => $v !== null);
    return new Request('GET', '/', [], $headers, '', false, ['REMOTE_ADDR' => $remote], $behind);
}

test('address: CF-Connecting-IP is read when the call comes from a Cloudflare address', function () {
    eq('198.51.100.4', cf_request('173.245.48.1', '198.51.100.4')->ip(), 'IPv4 range');
    eq('198.51.100.4', cf_request('104.23.255.254', '198.51.100.4')->ip(), 'inside 104.16.0.0/13');
    eq('2001:db8::4', cf_request('2606:4700::1', '2001:db8::4')->ip(), 'IPv6 range');
    eq('198.51.100.4', cf_request('::ffff:173.245.48.1', '198.51.100.4')->ip(), 'IPv4-in-IPv6 Cloudflare address');
});

test('address: a call from outside Cloudflare ignores CF-Connecting-IP and X-Forwarded-For', function () {
    eq('203.0.113.7', cf_request('203.0.113.7', '198.51.100.4')->ip(), 'spoofed header');
    eq('203.0.113.7', cf_request('203.0.113.7', null, forwarded: '198.51.100.4, 10.0.0.1')->ip());
    eq('104.32.0.1', cf_request('104.32.0.1', '198.51.100.4')->ip(), 'just past 104.24.0.0/14');
    eq('173.245.64.1', cf_request('173.245.64.1', '198.51.100.4')->ip(), 'just past 173.245.48.0/20');
    eq('2606:4701::1', cf_request('2606:4701::1', '198.51.100.4')->ip(), 'next IPv6 block');
});

test('address: X-Forwarded-For is never read, even from a Cloudflare address', function () {
    eq('173.245.48.1', cf_request('173.245.48.1', null, forwarded: '198.51.100.4')->ip());
});

test('address: a Cloudflare call with no or a bad CF-Connecting-IP keeps the connecting address', function () {
    eq('173.245.48.1', cf_request('173.245.48.1', null)->ip());
    eq('173.245.48.1', cf_request('173.245.48.1', 'not-an-ip')->ip());
    eq('173.245.48.1', cf_request('173.245.48.1', '198.51.100.4, 10.0.0.1')->ip(), 'a list is not one address');
});

test('address: with behind_cloudflare off the header is never trusted', function () {
    eq('173.245.48.1', cf_request('173.245.48.1', '198.51.100.4', behind: false)->ip());
});

test('address: the range check handles prefix lengths and families', function () {
    ok(fnx_ip_in_ranges('10.0.0.5', ['10.0.0.0/29']));
    ok(!fnx_ip_in_ranges('10.0.0.8', ['10.0.0.0/29']));
    ok(fnx_ip_in_ranges('10.1.2.3', ['10.0.0.0/8']));
    ok(!fnx_ip_in_ranges('10.0.0.1', ['2001:db8::/32']), 'IPv4 never matches an IPv6 range');
    ok(!fnx_ip_in_ranges('nonsense', ['10.0.0.0/8']));
    ok(!fnx_ip_in_ranges('10.0.0.1', ['10.0.0.0/99', 'bad']), 'broken entries match nothing');
});

test('address: the Cloudflare list is the published one (15 IPv4 and 7 IPv6 ranges)', function () {
    $ranges = fnx_cloudflare_ranges();
    eq(22, count($ranges));
    eq(7, count(array_filter($ranges, static fn (string $r): bool => str_contains($r, ':'))));
});

test('config: a missing, short or sample secret is refused at load, a real one is read', function () {
    $dir = temp_dir();
    $cases = ['missing' => [], 'sample' => ['secret' => 'CHANGE-ME-to-64-random-characters'], 'short' => ['secret' => 'abc'], 'not text' => ['secret' => 12345678901234567890123456789012]];
    foreach ($cases as $name => $values) {
        file_put_contents("$dir/$name.php", '<?php return ' . var_export($values, true) . ';');
        try {
            Config::load("$dir/$name.php");
            ok(false, "$name should be refused");
        } catch (RuntimeException $e) {
            eq('secret_missing', $e->getMessage(), $name);
        }
    }
    file_put_contents("$dir/good.php", '<?php return ' . var_export(['secret' => str_repeat('s3cret', 8), 'origin' => 'https://fnx.tools'], true) . ';');
    eq('https://fnx.tools', Config::load("$dir/good.php")->get('origin'));
});

test('run: errors are never shown, and a gate answers before the body is read', function () {
    $before = ini_get('display_errors');
    fnx_quiet_errors();
    eq('0', ini_get('display_errors'));
    ini_set('display_errors', (string) $before);

    $config = make_config();
    $deny = static fn (Config $c, Request $r): ?Response => Response::error(401, 'unauthorized');
    $r = fnx_gate($config, make_request('PUT', headers: ['Origin' => 'https://fnx.tools']), $deny);
    eq(401, $r->status);
    eq('https://fnx.tools', $r->headers['Access-Control-Allow-Origin']);
    eq(null, fnx_gate($config, make_request('PUT'), static fn (): ?Response => null));
    eq(null, fnx_gate($config, make_request('OPTIONS'), $deny), 'preflight skips the gate');
    eq(500, fnx_gate($config, make_request('PUT'), static function (): ?Response { throw new RuntimeException('x'); })->status);
});

test('run: a deferred body is not read, and a too-big Content-Length is noted without reading', function () {
    $saved = $_SERVER;
    $_SERVER['REQUEST_METHOD'] = 'PUT';
    $_SERVER['REQUEST_URI'] = '/api/backup/snapshots';
    $_SERVER['CONTENT_LENGTH'] = '100';
    $small = Request::fromGlobals('/api', 1000, false, true);
    eq('', $small->body);
    ok(!$small->bodyTooBig);
    $_SERVER['CONTENT_LENGTH'] = '5000';
    ok(Request::fromGlobals('/api', 1000, false, true)->bodyTooBig);
    ok(Request::fromGlobals('/api', 1000)->bodyTooBig, 'not deferred: refused on Content-Length too');
    $_SERVER = $saved;
    $r = $small->withBody('abc', false);
    eq('abc', $r->body);
    eq('/backup/snapshots', $r->path);
});

test('bearer token is read only in the right form', function () {
    eq('abcdefghijklmnopqrstuvwxyz', make_request(headers: ['Authorization' => 'Bearer abcdefghijklmnopqrstuvwxyz'])->bearer());
    eq(null, make_request(headers: ['Authorization' => 'Basic abcdefghijklmnopqrstuvwxyz'])->bearer());
    eq(null, make_request()->bearer());
});

test('a config is read by dotted name with a default', function () {
    $c = new Config(['a' => ['b' => 5]]);
    eq(5, $c->get('a.b'));
    eq('d', $c->get('a.c', 'd'));
});

test('a config opens one database connection and every call gets it; another config gets its own', function () {
    $c = new Config(['db' => ['dsn' => 'sqlite::memory:']]);
    $first = $c->pdo();
    ok($first === $c->pdo(), 'the same connection');
    $first->exec('CREATE TABLE t (a INTEGER)');
    eq(0, (int) $c->pdo()->query('SELECT COUNT(*) FROM t')->fetchColumn(), 'what one call made, the next sees');
    ok($first !== (new Config(['db' => ['dsn' => 'sqlite::memory:']]))->pdo());
});

// CORS

test('CORS: fnx.tools may read, another origin may not', function () {
    $own = fnx_cors_headers('https://fnx.tools', 'https://fnx.tools');
    eq('https://fnx.tools', $own['Access-Control-Allow-Origin']);
    ok(!array_key_exists('Access-Control-Allow-Credentials', $own), 'no credentials');
    $other = fnx_cors_headers('https://evil.example', 'https://fnx.tools');
    ok(!array_key_exists('Access-Control-Allow-Origin', $other));
    ok(!array_key_exists('Access-Control-Allow-Origin', fnx_cors_headers(null, 'https://fnx.tools')));
    ok(!array_key_exists('Access-Control-Allow-Origin', fnx_cors_headers('https://fnx.tools.evil.example', 'https://fnx.tools')));
    eq('Origin', $other['Vary']);
});

test('CORS: the preflight allows the backup header and methods for fnx.tools only', function () {
    $r = fnx_preflight('https://fnx.tools', 'https://fnx.tools');
    eq(204, $r->status);
    has('Authorization', $r->headers['Access-Control-Allow-Headers']);
    has('DELETE', $r->headers['Access-Control-Allow-Methods']);
    $foreign = fnx_preflight('https://evil.example', 'https://fnx.tools');
    ok(!array_key_exists('Access-Control-Allow-Origin', $foreign->headers));
    ok(!array_key_exists('Access-Control-Allow-Methods', $foreign->headers));
});

test('dispatch: CORS is added to answers and to errors, a thrown error is a bare 500', function () {
    $config = make_config();
    $ok = fnx_dispatch($config, make_request(headers: ['Origin' => 'https://fnx.tools']), fn () => Response::json([]));
    eq('https://fnx.tools', $ok->headers['Access-Control-Allow-Origin']);
    $boom = fnx_dispatch($config, make_request(headers: ['Origin' => 'https://fnx.tools']), function () {
        throw new RuntimeException('secret detail 203.0.113.7');
    });
    eq(500, $boom->status);
    ok(!str_contains($boom->body, '203.0.113.7'), 'no detail leaks');
    eq(['version' => 1, 'error' => 'server_error'], body($boom));
    $big = fnx_dispatch($config, new Request('POST', '/', [], [], '', true), fn () => Response::json([]));
    eq(413, $big->status);
    eq(204, fnx_dispatch($config, make_request('OPTIONS', headers: ['Origin' => 'https://fnx.tools']), fn () => Response::json([]))->status);
});

// Rate limiter

test('rate limit: allows up to the limit, then says 429 with a wait', function () {
    $limiter = new RateLimiter(new ArrayRateStore(), 'k', 0);
    for ($i = 0; $i < 3; $i++) {
        ok($limiter->check('b', '203.0.113.7', 3, 600, 1000)['allowed']);
    }
    $fourth = $limiter->check('b', '203.0.113.7', 3, 600, 1100);
    ok(!$fourth['allowed']);
    eq(500, $fourth['retryAfter']);
    $guard = $limiter->guard('b', '203.0.113.7', 3, 600, 1100);
    eq(429, $guard->status);
    eq('500', $guard->headers['Retry-After']);
    ok($limiter->check('b', '203.0.113.8', 3, 600, 1100)['allowed'], 'another caller is separate');
    ok($limiter->check('c', '203.0.113.7', 3, 600, 1100)['allowed'], 'another bucket is separate');
});

test('rate limit: the window expires', function () {
    $limiter = new RateLimiter(new ArrayRateStore(), 'k', 0);
    $limiter->check('b', 'x', 1, 60, 1000);
    ok(!$limiter->check('b', 'x', 1, 60, 1010)['allowed']);
    ok($limiter->check('b', 'x', 1, 60, 1061)['allowed']);
});

test('rate limit: the store holds only hashes, never the address', function () {
    $store = new ArrayRateStore();
    (new RateLimiter($store, 'k', 0))->check('b', '203.0.113.7', 5, 60, 1000);
    foreach (array_keys($store->items) as $key) {
        ok(!str_contains($key, '203.0.113.7'));
        eq(64, strlen($key));
    }
});

test('rate limit: an expired key starts over and sweep removes it', function () {
    $store = new ArrayRateStore();
    $limiter = new RateLimiter($store, 'k', 0);
    $limiter->check('b', 'x', 5, 60, 1000);
    $limiter->check('b', 'y', 5, 60, 1030);
    eq(2, count($store->items));
    $store->sweep(1060);
    eq(1, count($store->items), 'only the key whose window ended is removed');
    eq(1, $limiter->check('b', 'x', 1, 60, 1100)['allowed'] ? 1 : 0, 'the swept key counts from one again');
});

test('rate limit: the limiter sweeps on its own now and then', function () {
    $store = new ArrayRateStore();
    $store->items = ['old' => [3, 10]];
    (new RateLimiter($store, 'k', 1))->check('b', 'x', 5, 60, 1000);
    ok(!isset($store->items['old']), 'an expired row is gone after a write');
});

test('rate limit: a caller with no readable address is refused, not counted as everyone', function () {
    $limiter = new RateLimiter(new ArrayRateStore(), 'k', 0);
    eq(400, $limiter->guard('b', null, 3, 60)->status);
});

test('config: the file above the web root is used first, then config.php of the folder itself', function () {
    $dir = temp_dir();
    mkdir("$dir/web/api", 0700, true);
    eq("$dir/web/api/config.php", Config::path("$dir/web/api"));
    file_put_contents("$dir/fnx-config.php", '<?php return [];');
    eq("$dir/fnx-config.php", Config::path("$dir/web/api"));
});

test('transaction: fnx_in_transaction commits a result, and rolls back and rethrows when the work throws, leaving the connection usable', function () {
    $pdo = new PDO('sqlite::memory:', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    $pdo->exec('CREATE TABLE t (n INTEGER PRIMARY KEY)');
    eq(7, fnx_in_transaction($pdo, function () use ($pdo): int {
        $pdo->exec('INSERT INTO t VALUES (1)');
        return 7;
    }));
    $thrown = null;
    try {
        fnx_in_transaction($pdo, function () use ($pdo): void {
            $pdo->exec('INSERT INTO t VALUES (2)');
            $pdo->exec('INSERT INTO t VALUES (2)');
        });
    } catch (PDOException $e) {
        $thrown = $e;
    }
    ok($thrown !== null, 'the error is thrown again');
    ok(!$pdo->inTransaction(), 'no transaction left open');
    eq('1', (string) $pdo->query('SELECT COUNT(*) FROM t')->fetchColumn(), 'the failed work left nothing');
    $pdo->exec('INSERT INTO t VALUES (3)');
    eq('2', (string) $pdo->query('SELECT COUNT(*) FROM t')->fetchColumn(), 'the connection still works');
});
