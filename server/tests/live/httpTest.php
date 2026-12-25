<?php
declare(strict_types=1);

/**
 * The deployed folder over HTTP. Needs the variables listed in run.php: FNX_TEST_HTTP_BASE, FNX_TEST_HTTP_CONTAINER, FNX_TEST_MAIL_DIR.
 * The deployed copy must use the same database as FNX_TEST_DB_DSN and the base_path `/api`.
 */

if (getenv('FNX_TEST_HTTP_BASE') === false || getenv('FNX_TEST_HTTP_CONTAINER') === false || getenv('FNX_TEST_MAIL_DIR') === false) {
    echo "SKIPPED http tests: set FNX_TEST_HTTP_BASE, FNX_TEST_HTTP_CONTAINER and FNX_TEST_MAIL_DIR to run them.\n";
    return;
}

const FNX_ORIGIN = 'https://fnx.tools';

function api(string $method, string $path, ?string $token = null, ?string $body = null, array $headers = []): array
{
    if ($token !== null) {
        $headers[] = 'Authorization: Bearer ' . $token;
    }
    return live_http($method, rtrim((string) getenv('FNX_TEST_HTTP_BASE'), '/') . $path, $headers, $body);
}

function api_json(array $response): array
{
    $data = json_decode($response['body'], true);
    return is_array($data) ? $data : [];
}

function container_sh(string $command): string
{
    return (string) shell_exec('docker exec ' . escapeshellarg((string) getenv('FNX_TEST_HTTP_CONTAINER')) . ' sh -c ' . escapeshellarg($command) . ' 2>&1');
}

function forget_limits(): void
{
    live_pdo()->exec('DELETE FROM rate_limits');
}

/** @return string[] the mail files now in the folder */
function mail_files(): array
{
    return glob(rtrim((string) getenv('FNX_TEST_MAIL_DIR'), '/') . '/*.eml') ?: [];
}

/** The mail that appeared after `$known` (the files listed before the call); waits up to 8 seconds. */
function caught_mail(array $known): string
{
    for ($i = 0; $i < 80; $i++) {
        $new = array_values(array_diff(mail_files(), $known));
        if ($new !== []) {
            usleep(100_000);
            return (string) file_get_contents($new[0]);
        }
        usleep(100_000);
    }
    throw new RuntimeException('no mail arrived');
}

/** The mail with each base64 part decoded, so a test reads the words whether or not the mail carries an HTML part. */
function mail_decoded(string $mail): string
{
    return preg_replace_callback(
        '~Content-Transfer-Encoding: base64\r?\n\r?\n([A-Za-z0-9+/=\r\n]+)~',
        static fn (array $part): string => (string) base64_decode($part[1]),
        $mail,
    ) ?? $mail;
}

/** Waits for mails still on their way from an earlier test (the sendmail_path script takes 2 seconds), so none is taken for a new one. */
function let_mail_settle(): void
{
    sleep(3);
}

/** Asks for a code by mail and opens a session; returns the token. */
function sign_in(string $email): string
{
    $before = mail_files();
    $asked = api('POST', '/backup/code', null, json_encode(['email' => $email]), ['Content-Type: application/json']);
    eq(200, $asked['status'], 'code ask: ' . $asked['body']);
    preg_match('~code: (\d{6})~', mail_decoded(caught_mail($before)), $m);
    $session = api('POST', '/backup/session', null, json_encode(['email' => $email, 'code' => $m[1]]));
    eq(200, $session['status'], 'session: ' . $session['body']);
    return api_json($session)['token'];
}

test('http: every endpoint folder answers without a redirect', function () {
    live_empty_tables();
    foreach (['visitor', 'announcements', 'page-info?url=', 'usage', 'backup/snapshots', 'admin'] as $path) {
        $status = api('GET', '/' . $path)['status'];
        ok($status !== 301 && $status !== 302, "/$path answered $status");
    }
    eq(200, api('GET', '/visitor')['status']);
    eq(200, api('GET', '/admin')['status']);
});

test('http: files that must never be served are refused, even when present', function () {
    container_sh('cd /var/www/html/api && echo x > schema.sql && echo x > README.md && mkdir -p tests && echo "<?php echo 1;" > tests/x.php && echo "{}" > .fnx-upload.json && echo "{}" > sample.json && echo "<?php echo 1;" > config.sample.php && echo "dummy-value" > config.php.part && echo x > lib.part && chown -R www-data . ');
    foreach (['/config.php', '/config.php.part', '/lib.part', '/config.sample.php', '/schema.sql', '/README.md', '/lib/', '/lib/app.php', '/lib/config.php', '/tests/', '/tests/x.php', '/data/', '/data/announcements.json', '/data/backup/x.bin',
        '/.fnx-upload.json', '/.htaccess', '/sample.json', '/prices/cron.php', '/visitor/import.php', '/announcements/validate.php', '/admin/lib.php', '/backup/lib.php', '/prices/lib.php'] as $path) {
        $response = api('GET', $path);
        ok(in_array($response['status'], [403, 404], true), "$path answered {$response['status']}");
        ok(!str_contains($response['body'], 'secret') && !str_contains($response['body'], '<?php'), "$path leaked file text");
    }
    foreach (['/config.php', '/config.php.part', '/lib.part', '/schema.sql', '/lib/app.php', '/tests/x.php', '/.fnx-upload.json', '/data/', '/prices/cron.php', '/admin/lib.php'] as $path) {
        $refused = api('GET', $path);
        eq(403, $refused['status'], "$path is refused outright, not hidden by a missing file");
        ok(!str_contains($refused['body'], '/var/www'), "$path: the refusal page shows no file path");
    }
    eq(404, api('GET', '/nothing-here')['status']);
    eq(404, api('GET', '/prices/x/y')['status']);
    container_sh('cd /var/www/html/api && rm -rf schema.sql README.md tests .fnx-upload.json sample.json config.sample.php config.php.part lib.part');
});

test('http: every answer carries nosniff and a cache rule; JSON endpoints answer JSON with version 1', function () {
    foreach (['/visitor', '/nothing-here', '/config.php', '/announcements', '/backup/snapshots', '/page-info'] as $path) {
        $response = api('GET', $path);
        eq(['nosniff'], array_values(array_unique($response['headers']['x-content-type-options'] ?? [])), $path);
        ok(isset($response['headers']['cache-control']) || $response['status'] >= 400 && !in_array($path, ['/announcements', '/backup/snapshots', '/page-info'], true), "$path has Cache-Control");
    }
    $visitor = api('GET', '/visitor');
    eq(['no-store'], $visitor['headers']['cache-control']);
    has('application/json', $visitor['headers']['content-type'][0]);
    eq(1, api_json($visitor)['version']);
    foreach (['/visitor', '/page-info', '/backup/snapshots', '/admin'] as $path) {
        ok(!isset(api('GET', $path)['headers']['set-cookie']) || $path === '/admin' ? true : false, "$path sets no cookie");
    }
});

test('http: exactly one Cache-Control header on /prices, /announcements and on error answers', function () {
    live_empty_tables();
    foreach ([['GET', '/prices'], ['GET', '/announcements'], ['POST', '/prices'], ['GET', '/usage'], ['GET', '/backup/snapshots'], ['GET', '/page-info?url=']] as [$method, $path]) {
        $response = api($method, $path);
        eq(1, count($response['headers']['cache-control'] ?? []), "$method $path ({$response['status']}) has one Cache-Control");
    }
});

test('http: visitor answers the caller, hides cookies, and CORS allows only https://fnx.tools', function () {
    $response = api('GET', '/visitor', null, null, ['Origin: ' . FNX_ORIGIN, 'Cookie: a=1', 'Accept-Language: ar', 'User-Agent: live-http']);
    eq(200, $response['status']);
    $data = api_json($response);
    eq(['version', 'ip', 'ipVersion', 'headers', 'credit'], array_keys($data));
    eq(4, $data['ipVersion']);
    $names = array_column($data['headers'], 'name');
    ok(in_array('User-Agent', $names, true) && in_array('Accept-Language', $names, true) && !in_array('Cookie', $names, true));
    eq([FNX_ORIGIN], $response['headers']['access-control-allow-origin']);
    ok(!isset($response['headers']['access-control-allow-credentials']));
    ok(!isset(api('GET', '/visitor', null, null, ['Origin: https://evil.example'])['headers']['access-control-allow-origin']));
    $preflight = api('OPTIONS', '/backup/snapshots', null, null, ['Origin: ' . FNX_ORIGIN, 'Access-Control-Request-Method: PUT']);
    eq(204, $preflight['status']);
    has('PUT', $preflight['headers']['access-control-allow-methods'][0]);
    has('Authorization', $preflight['headers']['access-control-allow-headers'][0]);
    ok(!isset(api('OPTIONS', '/backup/snapshots', null, null, ['Origin: https://evil.example'])['headers']['access-control-allow-origin']));
    eq(404, api('POST', '/visitor', null, '{}')['status']);
});

test('http: prices serves the stored body, 503 while none, 404 for a wrong method (no outside request: the run is fresh)', function () {
    live_empty_tables();
    $store = new PdoPricesStore(live_pdo());
    $now = (int) round(microtime(true) * 1000);
    $store->recordRun($now, true, null);
    $none = api('GET', '/prices');
    eq(503, $none['status']);
    eq('no_data', api_json($none)['error']);
    $store->publish('{"version":1,"dollar":{"iqdPer100":148500}}', $now);
    $served = api('GET', '/prices', null, null, ['Origin: ' . FNX_ORIGIN]);
    eq(200, $served['status']);
    eq('{"version":1,"dollar":{"iqdPer100":148500}}', $served['body']);
    eq(['max-age=900'], $served['headers']['cache-control']);
    eq(404, api('POST', '/prices', null, '{}')['status']);
});

test('http: the data folder is made on first use, closed to the owner only, and never served', function () {
    live_empty_tables();
    forget_limits();
    container_sh('rm -rf /var/www/html/api/data');
    eq('absent', trim(container_sh('test -e /var/www/html/api/data && echo present || echo absent')));
    $token = sign_in('first@example.test');
    $snapshot = '{"version":1,"snapshot":{"a":1}}';
    $put = api('PUT', '/backup/snapshots', $token, $snapshot);
    eq(200, $put['status'], $put['body']);
    eq('700 www-data', trim(container_sh('stat -c "%a %U" /var/www/html/api/data')));
    $id = api_json($put)['snapshot']['id'];
    eq(true, trim(container_sh("test -f /var/www/html/api/data/backup/$id.bin && echo yes")) === 'yes');
    eq(403, api('GET', "/data/backup/$id.bin")['status']);
    eq(403, api('GET', '/data/')['status']);
    $stored = container_sh("cat /var/www/html/api/data/backup/$id.bin | head -c 200");
    ok(!str_contains($stored, '"snapshot"'), 'the stored file is encrypted');
    api('DELETE', '/backup/account', $token);
    forget_limits();
});

test('http: announcements: an empty list with no file, then the file with an ETag and 304 for the same ETag', function () {
    container_sh('mkdir -p /var/www/html/api/data && rm -f /var/www/html/api/data/announcements.json');
    $missing = api('GET', '/announcements');
    eq(200, $missing['status']);
    eq([], api_json($missing)['items']);
    $sample = (string) file_get_contents(__DIR__ . '/../../announcements/announcements.sample.json');
    container_sh('cat > /var/www/html/api/data/announcements.json <<\'JSONEND\'' . "\n" . $sample . "\nJSONEND\n");
    $ok = api('GET', '/announcements');
    eq(200, $ok['status'], $ok['body']);
    eq(['max-age=3600'], $ok['headers']['cache-control']);
    $etag = $ok['headers']['etag'][0];
    eq(304, api('GET', '/announcements', null, null, ['If-None-Match: ' . $etag])['status']);
    container_sh('echo "[{" > /var/www/html/api/data/announcements.json');
    eq(500, api('GET', '/announcements')['status'], 'a broken file is a 500, not a half answer');
    container_sh('rm -f /var/www/html/api/data/announcements.json');
});

test('http: usage accepts a good report even with Matomo unreachable, and refuses bad, big and wrong-method ones', function () {
    $tool = trim(container_sh("php -r '\$c = require \"/var/www/html/api/config.php\"; echo \$c[\"usage\"][\"allowed_tools\"][0];'"));
    ok($tool !== '', 'the built config lists tool ids');
    $good = json_encode(['version' => 1, 'visitor' => '0123456789abcdef', 'events' => [['event' => 'tool-opened', 'name' => $tool, 'from' => 'search'], ['event' => 'home-opened', 'from' => 'normal']]]);
    $started = microtime(true);
    $response = api('POST', '/usage', null, $good, ['Origin: ' . FNX_ORIGIN]);
    eq(200, $response['status'], $response['body']);
    eq(['version' => 1, 'ok' => true], api_json($response));
    ok(microtime(true) - $started < 5, 'a dead Matomo does not hold the answer');
    foreach ([
        'not json' => 'nope',
        'unknown tool' => json_encode(['version' => 1, 'visitor' => '0123456789abcdef', 'events' => [['event' => 'tool-opened', 'name' => 'no-such-tool', 'from' => 'search']]]),
        'upper-case visitor' => json_encode(['version' => 1, 'visitor' => '0123456789ABCDEF', 'events' => [['event' => 'home-opened', 'from' => 'normal']]]),
        'no events' => json_encode(['version' => 1, 'visitor' => '0123456789abcdef', 'events' => []]),
        'extra key' => json_encode(['version' => 1, 'visitor' => '0123456789abcdef', 'events' => [['event' => 'home-opened', 'from' => 'normal']], 'ip' => '1.2.3.4']),
    ] as $label => $body) {
        eq(400, api('POST', '/usage', null, $body)['status'], $label);
    }
    eq(413, api('POST', '/usage', null, str_repeat('x', 5000))['status'], 'over 4096 bytes');
    eq(404, api('GET', '/usage')['status']);
});

test('http: page-info refuses non-public and malformed addresses and limits a caller to 30 per window', function () {
    forget_limits();
    eq(400, api('GET', '/page-info')['status'], 'no url');
    foreach (['http://127.0.0.1/', 'http://localhost/', 'http://169.254.169.254/latest/', 'http://10.0.0.1/', 'http://[::1]/', 'ftp://example.com/', 'javascript:alert(1)', 'http://example.com:8080/', 'notaurl', 'http://nodot/', 'file:///etc/passwd'] as $url) {
        $response = api('GET', '/page-info?url=' . rawurlencode($url));
        eq(400, $response['status'], $url . ' ' . $response['body']);
    }
    eq(404, api('POST', '/page-info?url=http%3A%2F%2Fexample.com%2F')['status']);
    forget_limits();
    $last = null;
    for ($i = 1; $i <= 31; $i++) {
        $last = api('GET', '/page-info?url=' . rawurlencode('http://127.0.0.1/'));
        if ($i <= 30) {
            eq(400, $last['status'], "call $i");
        }
    }
    eq(429, $last['status']);
    ok((int) $last['headers']['retry-after'][0] > 0 && (int) $last['headers']['retry-after'][0] <= 600);
    forget_limits();
});

test('http: page-info reads one real page (one request to Telegram, only with FNX_TEST_ALLOW_TELEGRAM=1)', function () {
    if (getenv('FNX_TEST_ALLOW_TELEGRAM') !== '1') {
        return;
    }
    forget_limits();
    $response = api('GET', '/page-info?url=' . rawurlencode('https://t.me/iqborsa'));
    eq(200, $response['status'], $response['body']);
    $data = api_json($response);
    eq('https://t.me/iqborsa', $data['url']);
    ok(isset($data['title']) && $data['title'] !== '', 'a title');
    eq(['max-age=86400'], $response['headers']['cache-control']);
});

test('http: backup refuses bad input, no sign-in, a wrong token and a wrong route', function () {
    forget_limits();
    $json = ['Content-Type: application/json'];
    foreach ([
        'not json' => 'nope', 'no email' => '{}', 'bad email' => '{"email":"nope"}', 'extra key' => '{"email":"a@example.test","x":1}',
        'email not text' => '{"email":5}', 'array body' => '[1]', 'wrong version' => '{"email":"a@example.test","version":2}',
    ] as $label => $body) {
        forget_limits();
        eq(400, api('POST', '/backup/code', null, $body, $json)['status'], $label);
    }
    forget_limits();
    eq(413, api('POST', '/backup/code', null, '{"email":"' . str_repeat('a', 3000) . '@example.test"}', $json)['status'], 'too big');
    foreach ([
        'short code' => '{"email":"a@example.test","code":"12345"}', 'letters' => '{"email":"a@example.test","code":"abcdef"}',
        'number' => '{"email":"a@example.test","code":123456}', 'no code' => '{"email":"a@example.test"}',
    ] as $label => $body) {
        forget_limits();
        eq(400, api('POST', '/backup/session', null, $body, $json)['status'], $label);
    }
    forget_limits();
    eq(401, api('POST', '/backup/session', null, '{"email":"nobody@example.test","code":"123456"}', $json)['status'], 'no code was asked for');
    foreach ([['GET', '/backup/snapshots'], ['PUT', '/backup/snapshots'], ['GET', '/backup/snapshots/' . str_repeat('a', 32)], ['DELETE', '/backup/snapshots/' . str_repeat('a', 32)], ['DELETE', '/backup/account']] as [$method, $path]) {
        eq(401, api($method, $path, null, $method === 'PUT' ? '{"version":1,"snapshot":{}}' : null)['status'], "$method $path with no token");
        eq(401, api($method, $path, str_repeat('b', 64), $method === 'PUT' ? '{"version":1,"snapshot":{}}' : null)['status'], "$method $path with an unknown token");
    }
    eq(401, api('GET', '/backup/snapshots', null, null, ['Authorization: Basic abc'])['status']);
    eq(404, api('POST', '/backup/snapshots', str_repeat('b', 64), '{}')['status']);
    eq(404, api('GET', '/backup/account', str_repeat('b', 64))['status']);
    eq(404, api('GET', '/backup/snapshots/not-an-id', str_repeat('b', 64))['status']);
    eq(404, api('GET', '/backup/nothing')['status']);
    $started = microtime(true);
    $big = api('PUT', '/backup/snapshots', null, str_repeat('x', 12_000_000));
    eq(401, $big['status'], 'a big upload with no session is refused before its body is read');
    ok(microtime(true) - $started < 10);
});

test('http: backup code limits: 3 per email, 5 per address, a network gets 5 tries per email', function () {
    forget_limits();
    $json = ['Content-Type: application/json'];
    $ask = static fn (string $email): array => api('POST', '/backup/code', null, json_encode(['email' => $email]), $json);
    for ($i = 1; $i <= 3; $i++) {
        eq(200, $ask('limit@example.test')['status'], "ask $i");
    }
    $fourth = $ask('limit@example.test');
    eq(429, $fourth['status']);
    ok((int) $fourth['headers']['retry-after'][0] > 0);
    eq(200, $ask('other1@example.test')['status'], 'another email is counted on its own; the refused 4th still counted, so this is the 5th of the address');
    eq(429, $ask('other2@example.test')['status'], '6th of the address');
    forget_limits();
    $before = mail_files();
    eq(200, $ask('tries@example.test')['status']);
    preg_match('~code: (\d{6})~', mail_decoded(caught_mail($before)), $m);
    $wrong = $m[1] === '000000' ? '111111' : '000000';
    for ($i = 1; $i <= 5; $i++) {
        eq(401, api('POST', '/backup/session', null, json_encode(['email' => 'tries@example.test', 'code' => $wrong]), $json)['status'], "try $i");
    }
    eq(401, api('POST', '/backup/session', null, json_encode(['email' => 'tries@example.test', 'code' => $m[1]]), $json)['status'], 'the right code from the same network after 5 wrong ones is refused');
    forget_limits();
});

test('http: a whole backup round: code by mail, session, upload, list, download byte for byte, delete, delete the account', function () {
    live_empty_tables();
    forget_limits();
    $before = mail_files();
    $asked = api('POST', '/backup/code', null, json_encode(['email' => ' Round.Trip@Example.TEST ']), ['Content-Type: application/json', 'Origin: ' . FNX_ORIGIN]);
    eq(200, $asked['status']);
    eq(['version' => 1, 'ok' => true, 'expiresInSeconds' => 600], api_json($asked));
    $mail = mail_decoded(caught_mail($before));
    has('To: round.trip@example.test', $mail);
    has('رمز النسخ الاحتياطي', $mail);
    preg_match('~code: (\d{6})~', $mail, $m);
    $session = api('POST', '/backup/session', null, json_encode(['email' => 'round.trip@example.test', 'code' => $m[1]]));
    eq(200, $session['status']);
    $s = api_json($session);
    eq(['version', 'token', 'expiresAt', 'quotaBytes', 'usedBytes'], array_keys($s));
    eq([64, 26214400, 0], [strlen($s['token']), $s['quotaBytes'], $s['usedBytes']]);
    ok(strtotime($s['expiresAt']) > time() + 29 * 86400 && strtotime($s['expiresAt']) < time() + 31 * 86400, '30 days');
    $token = $s['token'];
    eq(401, api('POST', '/backup/session', null, json_encode(['email' => 'round.trip@example.test', 'code' => $m[1]]))['status'], 'a code works once');

    $empty = api('GET', '/backup/snapshots', $token);
    eq(['version' => 1, 'snapshots' => [], 'usedBytes' => 0, 'quotaBytes' => 26214400], api_json($empty));
    eq(['no-store'], $empty['headers']['cache-control']);

    $snapshot = '{"version":1,"snapshot":{"title":"نسخة","n":[1,2.50,true,null],"s":"line\u0000\n\"q\" / ü"}}';
    $put = api('PUT', '/backup/snapshots', $token, $snapshot, ['Content-Type: application/json']);
    eq(200, $put['status'], $put['body']);
    $made = api_json($put);
    eq(strlen($snapshot), $made['snapshot']['bytes']);
    eq(strlen($snapshot), $made['usedBytes']);
    eq(1, preg_match('~^[a-f0-9]{32}$~', $made['snapshot']['id']));
    $id = $made['snapshot']['id'];

    $list = api_json(api('GET', '/backup/snapshots', $token));
    eq([$id], array_column($list['snapshots'], 'id'));
    eq(strlen($snapshot), $list['usedBytes']);
    $download = api('GET', '/backup/snapshots/' . $id, $token);
    eq(200, $download['status']);
    eq($snapshot, $download['body'], 'byte for byte');
    eq(['no-store'], $download['headers']['cache-control']);

    // Another person.
    $other = sign_in('someone.else@example.test');
    eq(404, api('GET', '/backup/snapshots/' . $id, $other)['status'], "another person's snapshot");
    eq(404, api('DELETE', '/backup/snapshots/' . $id, $other)['status']);
    eq([], api_json(api('GET', '/backup/snapshots', $other))['snapshots']);
    eq(200, api('GET', '/backup/snapshots/' . $id, $token)['status'], 'still there');

    // Bad uploads.
    foreach (['not json' => 'nope', 'snapshot a list' => '{"version":1,"snapshot":[1]}', 'no snapshot' => '{"version":1}', 'version 2' => '{"version":2,"snapshot":{}}', 'extra key' => '{"version":1,"snapshot":{},"x":1}', 'top level list' => '[]'] as $label => $body) {
        eq(400, api('PUT', '/backup/snapshots', $token, $body)['status'], $label);
    }

    eq(200, api('DELETE', '/backup/snapshots/' . $id, $token)['status']);
    eq(404, api('GET', '/backup/snapshots/' . $id, $token)['status']);
    eq(404, api('DELETE', '/backup/snapshots/' . $id, $token)['status']);
    eq('no', trim(container_sh("test -f /var/www/html/api/data/backup/$id.bin && echo yes || echo no")));

    $second = api_json(api('PUT', '/backup/snapshots', $token, $snapshot))['snapshot']['id'];
    eq(200, api('DELETE', '/backup/account', $token)['status']);
    eq(401, api('GET', '/backup/snapshots', $token)['status'], 'the session died with the account');
    eq('no', trim(container_sh("test -f /var/www/html/api/data/backup/$second.bin && echo yes || echo no")), 'its file is gone');
    eq(200, api('GET', '/backup/snapshots', $other)['status'], 'the other account is untouched');
    api('DELETE', '/backup/account', $other);
    eq(0, (int) live_pdo()->query('SELECT COUNT(*) FROM backup_accounts')->fetchColumn());
    eq(0, (int) live_pdo()->query('SELECT COUNT(*) FROM backup_sessions')->fetchColumn());
    eq(0, (int) live_pdo()->query('SELECT COUNT(*) FROM backup_snapshots')->fetchColumn());
    forget_limits();
});

test('http: the quota: a second snapshot that would pass 25 MiB is 413, and so is a body past the limit', function () {
    forget_limits();
    $token = sign_in('quota@example.test');
    $make = static fn (int $bytes): string => '{"version":1,"snapshot":{"d":"' . str_repeat('A', $bytes - 31) . '"}}';
    $first = api('PUT', '/backup/snapshots', $token, $make(14_000_000));
    eq(200, $first['status'], $first['body']);
    $over = api('PUT', '/backup/snapshots', $token, $make(14_000_000));
    eq(413, $over['status']);
    eq('over_quota', api_json($over)['error']);
    $huge = api('PUT', '/backup/snapshots', $token, $make(26_214_400 + 65_536 + 10));
    eq(413, $huge['status'], 'past quota plus the wrapper');
    $list = api_json(api('GET', '/backup/snapshots', $token));
    eq(1, count($list['snapshots']), 'nothing half-written');
    api('DELETE', '/backup/account', $token);
    forget_limits();
});

test('http: a 25 MB snapshot is stored and comes back intact with memory_limit 128M', function () {
    forget_limits();
    $limit = trim(container_sh('php -r \'echo ini_get("memory_limit");\''));
    eq('128M', $limit);
    $token = sign_in('big@example.test');
    $body = '{"version":1,"snapshot":{"d":"' . str_repeat('Ab9/', 6_250_000) . '"}}';
    ok(strlen($body) >= 25_000_000 && strlen($body) <= 26_214_400, 'size ' . strlen($body));
    $put = api('PUT', '/backup/snapshots', $token, $body, ['Content-Type: application/json']);
    eq(200, $put['status'], substr($put['body'], 0, 200));
    $id = api_json($put)['snapshot']['id'];
    $download = api('GET', '/backup/snapshots/' . $id, $token);
    eq(200, $download['status'], substr($download['body'], 0, 200));
    ok($download['body'] === $body, 'the 25 MB body came back unchanged');
    api('DELETE', '/backup/account', $token);
    forget_limits();
});

test('http: a 25 MB snapshot made of many small objects is stored too (decoding it needs far more memory than its size)', function () {
    forget_limits();
    $token = sign_in('small-objects@example.test');
    $item = '{"id":1,"t":"x","done":false},';
    $count = intdiv(25_000_000, strlen($item));
    $body = '{"version":1,"snapshot":{"items":[' . str_repeat($item, $count) . '{"id":0}]}}';
    ok(strlen($body) <= 26_214_400);
    $put = api('PUT', '/backup/snapshots', $token, $body, ['Content-Type: application/json']);
    eq(200, $put['status'], substr($put['body'], 0, 200));
    $id = api_json($put)['snapshot']['id'];
    ok(api('GET', '/backup/snapshots/' . $id, $token)['body'] === $body);
    api('DELETE', '/backup/account', $token);
    forget_limits();
});

test('http: admin: code by mail, used once, cookie flags, session, logout, old links 404', function () {
    live_empty_tables();
    forget_limits();
    $form = ['Content-Type: application/x-www-form-urlencoded'];
    $page = api('GET', '/admin');
    eq(200, $page['status']);
    has('Email me a sign-in code', $page['body']);
    foreach (['x-frame-options' => 'DENY', 'referrer-policy' => 'no-referrer', 'x-content-type-options' => 'nosniff', 'cache-control' => 'no-store'] as $name => $value) {
        eq([$value], array_values(array_unique($page['headers'][$name])), $name);
    }
    has("default-src 'none'", $page['headers']['content-security-policy'][0]);

    $before = mail_files();
    $stranger = api('POST', '/admin/code', null, 'email=' . rawurlencode('stranger@example.test'), $form);
    eq(200, $stranger['status']);
    usleep(1_500_000);
    eq($before, mail_files(), 'no mail for another address');
    $sent = api('POST', '/admin/code', null, 'email=' . rawurlencode('Admin@Example.test'), $form);
    eq(200, $sent['status']);
    $plain = static fn (string $body): string => preg_replace('~nonce="[^"]+"|nonce-[^\';]+~', '', $body);
    ok($plain($stranger['body']) === $plain($sent['body']), 'the same page for any address');
    has('name="code"', $sent['body']);
    $mail = mail_decoded(caught_mail($before));
    has('To: admin@example.test', $mail);
    ok(preg_match('~sign-in code: (\d{6})~', $mail, $m) === 1, 'the mail holds a code');
    ok(!str_contains($mail, '/admin/enter'), 'and no link');
    $code = $m[1];

    foreach (['/admin/link', '/admin/enter?t=' . str_repeat('a', 64)] as $old) {
        eq(404, api('GET', $old)['status'], "GET $old");
    }
    eq(404, api('POST', '/admin/link', null, 'email=admin%40example.test', $form)['status']);

    $wrong = $code === '000000' ? '111111' : '000000';
    $bad = api('POST', '/admin/enter', null, 'code=' . $wrong, $form);
    eq(401, $bad['status']);
    has('That code is wrong or has expired.', $bad['body']);
    $entered = api('POST', '/admin/enter', null, 'code=' . substr($code, 0, 3) . '+' . substr($code, 3), $form);
    eq(303, $entered['status']);
    eq(['/api/admin'], $entered['headers']['location']);
    $cookie = $entered['headers']['set-cookie'][0];
    ok(preg_match('~^fnx_admin=([a-f0-9]{64}); Max-Age=86400; Path=/api/admin; HttpOnly; Secure; SameSite=Strict$~', $cookie, $c) === 1, $cookie);
    $second = api('POST', '/admin/enter', null, 'code=' . $code, $form);
    eq(401, $second['status'], 'the code is used once');
    ok(!isset($second['headers']['set-cookie']));

    $session = ['Cookie: fnx_admin=' . $c[1]];
    $home = api('GET', '/admin', null, null, $session);
    eq(200, $home['status']);
    has('Sign out', $home['body']);
    has('Prices timer', $home['body']);
    ok(!str_contains(api('GET', '/admin', null, null, ['Cookie: fnx_admin=' . str_repeat('0', 64)])['body'], 'Sign out'), 'a made-up cookie is not a session');

    $out = api('POST', '/admin/logout', null, '', $session);
    eq(303, $out['status']);
    has('Max-Age=0', $out['headers']['set-cookie'][0]);
    ok(!str_contains(api('GET', '/admin', null, null, $session)['body'], 'Sign out'), 'the session ended');
    eq(404, api('GET', '/admin/nothing')['status']);
    forget_limits();
});

test('http: admin: a second request keeps the live code, an expired code fails, tries and requests are limited', function () {
    live_empty_tables();
    forget_limits();
    $form = ['Content-Type: application/x-www-form-urlencoded'];
    $before = mail_files();
    api('POST', '/admin/code', null, 'email=admin%40example.test', $form);
    preg_match('~sign-in code: (\d{6})~', mail_decoded(caught_mail($before)), $m);
    $first = $m[1];
    $row = live_pdo()->query('SELECT code_hash, expires_at, attempts FROM admin_codes')->fetch(PDO::FETCH_ASSOC);
    $wrong = $first === '000000' ? '111111' : '000000';
    api('POST', '/admin/enter', null, 'code=' . $wrong, $form);
    api('POST', '/admin/code', null, 'email=admin%40example.test', $form);
    usleep(1_500_000);
    eq(1, count(array_diff(mail_files(), $before)), 'no second mail while the code is alive');
    $after = live_pdo()->query('SELECT code_hash, expires_at, attempts FROM admin_codes')->fetch(PDO::FETCH_ASSOC);
    eq([$row['code_hash'], $row['expires_at'], 1], [$after['code_hash'], $after['expires_at'], (int) $after['attempts']], 'same code, one try used');
    live_pdo()->exec('UPDATE admin_codes SET expires_at = ' . (time() - 1));
    eq(401, api('POST', '/admin/enter', null, 'code=' . $first, $form)['status'], 'expired');
    eq(401, api('POST', '/admin/enter', null, 'code=nonsense', $form)['status']);

    forget_limits();
    $statuses = [];
    for ($i = 0; $i < 6; $i++) {
        $statuses[] = api('POST', '/admin/code', null, 'email=admin%40example.test', $form)['status'];
    }
    eq([200, 200, 200, 200, 200, 429], $statuses, '5 code requests per network, then 429');
    forget_limits();
    $statuses = [];
    for ($i = 0; $i < 11; $i++) {
        $statuses[] = api('POST', '/admin/enter', null, 'code=222222', $form)['status'];
    }
    eq(429, $statuses[10], '10 sign-in tries, then 429');
    eq(401, $statuses[9]);
    forget_limits();
});

test('http: admin: the code mail comes after the answer, as one multipart mail with a text and an HTML part holding the same code', function () {
    let_mail_settle();
    live_empty_tables();
    forget_limits();
    $before = mail_files();
    $started = microtime(true);
    $answer = api('POST', '/admin/code', null, 'email=admin%40example.test', ['Content-Type: application/x-www-form-urlencoded', 'Accept-Encoding: gzip']);
    $took = microtime(true) - $started;
    eq(200, $answer['status']);
    ok($took < 1.5, 'the answer waited for the mail: ' . round($took, 2) . ' s (the sendmail_path script must take 2 s to finish)');
    eq($before, mail_files(), 'the mail is not there yet when the answer arrives');
    $raw = caught_mail($before);
    ok(preg_match('~Content-Type: multipart/alternative; boundary="?([^"\r\n;]+)"?~i', $raw, $b) === 1, 'multipart/alternative');
    $parts = array_values(array_filter(explode('--' . $b[1], $raw), static fn (string $p): bool => stripos($p, 'Content-Type: text/') !== false));
    eq(2, count($parts), 'two parts');
    eq(1, preg_match('~Content-Type: text/plain~i', $parts[0]), 'text first');
    eq(1, preg_match('~Content-Type: text/html~i', $parts[1]), 'HTML last');
    $decoded = array_map('mail_decoded', $parts);
    ok(preg_match('~sign-in code: (\d{6})~', $decoded[0], $text) === 1, 'the text part holds the code');
    has($text[1], $decoded[1]);
    ok(!str_contains($decoded[1], '<script'), 'no script in the HTML part');
    forget_limits();
});

test('http: admin: a code works once even with simultaneous tries', function () {
    let_mail_settle();
    live_empty_tables();
    forget_limits();
    $before = mail_files();
    api('POST', '/admin/code', null, 'email=admin%40example.test', ['Content-Type: application/x-www-form-urlencoded']);
    ok(preg_match('~sign-in code: (\d{6})~', mail_decoded(caught_mail($before)), $m) === 1);
    $url = rtrim((string) getenv('FNX_TEST_HTTP_BASE'), '/') . '/admin/enter';
    $results = live_parallel(array_fill(0, 6, ['job' => 'adminenter', 'url' => $url, 'code' => $m[1], 'times' => 1]));
    $statuses = array_merge(...array_map(static fn (array $r): array => $r['result'], $results));
    sort($statuses);
    eq([303, 401, 401, 401, 401, 401], $statuses);
    eq(1, (int) live_pdo()->query('SELECT COUNT(*) FROM admin_sessions')->fetchColumn(), 'one session');
    forget_limits();
});

test('http: admin: 25 wrong tries in all, from parallel workers, lock the code even against the right one', function () {
    let_mail_settle();
    live_empty_tables();
    forget_limits();
    $before = mail_files();
    api('POST', '/admin/code', null, 'email=admin%40example.test', ['Content-Type: application/x-www-form-urlencoded']);
    ok(preg_match('~sign-in code: (\d{6})~', mail_decoded(caught_mail($before)), $m) === 1);
    $wrong = $m[1] === '123456' ? '654321' : '123456';
    $url = rtrim((string) getenv('FNX_TEST_HTTP_BASE'), '/') . '/admin/enter';
    for ($round = 0; $round < 3; $round++) {
        forget_limits();
        live_parallel(array_fill(0, 3, ['job' => 'adminenter', 'url' => $url, 'code' => $wrong, 'times' => 3]));
    }
    eq(FNX_ADMIN_CODE_TRIES, (int) live_pdo()->query('SELECT attempts FROM admin_codes')->fetchColumn(), '27 wrong tries, 25 counted');
    forget_limits();
    eq(401, api('POST', '/admin/enter', null, 'code=' . $m[1], ['Content-Type: application/x-www-form-urlencoded'])['status'], 'the right code after 25 wrong ones');
    eq(0, (int) live_pdo()->query('SELECT COUNT(*) FROM admin_sessions')->fetchColumn());
    forget_limits();
});
