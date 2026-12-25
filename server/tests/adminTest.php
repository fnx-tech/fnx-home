<?php
declare(strict_types=1);

require_once __DIR__ . '/../lib/app.php';
require_once __DIR__ . '/../backup/lib.php';
require_once __DIR__ . '/../prices/lib.php';
require_once __DIR__ . '/../admin/lib.php';

final class AdminMailCapture implements Mailer
{
    public array $sent = [];

    public function send(string $to, string $subject, string $text, ?string $html = null): bool
    {
        $this->sent[] = [$to, $subject, $text, $html];
        return true;
    }

    public function lastCode(): string
    {
        preg_match('~: (\d{6})~', end($this->sent)[2], $m);
        return $m[1];
    }
}

/** @return array{AdminService,ArrayAdminStore,AdminMailCapture,object} */
function admin_rig(string $statsUrl = '', ?\Closure $defer = null): array
{
    $store = new ArrayAdminStore();
    $mail = new AdminMailCapture();
    $time = new class { public int $now = 1_800_000_000; };
    $service = new AdminService(
        $store, $mail, new RateLimiter(new ArrayRateStore(), 'k', 0), 'secret', 'owner@example.com',
        '/api', 86400, static fn (): int => $time->now, $statsUrl, $defer,
    );
    return [$service, $store, $mail, $time];
}

function admin_call(AdminService $service, string $method, string $path, array $form = [], ?string $cookie = null, array $query = [], string $ip = '203.0.113.7'): Response
{
    $headers = $cookie === null ? [] : ['Cookie' => $cookie];
    return $service->handle(make_request($method, $path, $headers, http_build_query($form), $query, ['REMOTE_ADDR' => $ip]));
}

function admin_page_of(Response $r): string
{
    return preg_replace('~nonce-[^\'"]+|nonce="[^"]+"~', '', $r->body);
}

/** Ask for a code as the admin, type it, and return the session cookie value. */
function admin_sign_in(AdminService $service, AdminMailCapture $mail): string
{
    admin_call($service, 'POST', '/admin/code', ['email' => 'owner@example.com']);
    $r = admin_call($service, 'POST', '/admin/enter', ['code' => $mail->lastCode()]);
    eq(303, $r->status);
    preg_match('~fnx_admin=([a-f0-9]{64})~', $r->headers['Set-Cookie'], $m);
    return $m[1];
}

test('admin: a code request answers the same for the admin address and any other, with the code form', function () {
    [$service, , $mail] = admin_rig();
    $mine = admin_call($service, 'POST', '/admin/code', ['email' => 'Owner@Example.com ']);
    $other = admin_call($service, 'POST', '/admin/code', ['email' => 'stranger@example.com'], ip: '198.51.100.1');
    $empty = admin_call($service, 'POST', '/admin/code', [], ip: '198.51.100.2');
    eq(200, $mine->status);
    eq(200, $other->status);
    eq(200, $empty->status);
    ok(admin_page_of($mine) === admin_page_of($other) && admin_page_of($mine) === admin_page_of($empty), 'same page');
    has('If that is the admin address, a sign-in code is on its way. It works once, for 10 minutes.', $mine->body);
    has('action="/api/admin/enter"', $mine->body);
    ok(!str_contains($mine->body, 'name="email"'), 'the email is not asked again');
    eq(1, count($mail->sent), 'only the admin address gets mail');
    eq('owner@example.com', $mail->sent[0][0]);
});

test('admin: the code field is one numeric one-time-code text input', function () {
    [$service] = admin_rig();
    $body = admin_call($service, 'POST', '/admin/code', ['email' => 'owner@example.com'])->body;
    has('<input type="text" name="code" inputmode="numeric" autocomplete="one-time-code"', $body);
    eq(1, substr_count($body, '<input'));
    ok(!str_contains($body, '<script'));
});

test('admin: the mail holds a 6-digit code in text and HTML and no link, and is sent after the answer', function () {
    $jobs = [];
    [$service, $store, $mail] = admin_rig(defer: static function (callable $job) use (&$jobs): void {
        $jobs[] = $job;
    });
    eq(200, admin_call($service, 'POST', '/admin/code', ['email' => 'owner@example.com'])->status);
    eq([], $mail->sent, 'nothing is sent while the answer is made');
    ok($store->code !== null, 'the code is stored before the answer goes out');
    eq(1, count($jobs));
    $jobs[0]();
    eq('owner@example.com', $mail->sent[0][0]);
    $code = $mail->lastCode();
    has($code, $mail->sent[0][3]);
    ok(!str_contains($mail->sent[0][2] . $mail->sent[0][3], '/admin'), 'no sign-in link in the mail');
    ok(!str_contains($mail->sent[0][2], 'http'), 'no address at all in the text part');
    admin_call($service, 'POST', '/admin/code', ['email' => 'stranger@example.com'], ip: '198.51.100.1');
    eq(1, count($jobs), 'a stranger starts no job');
});

test('admin: the code is stored only as a keyed hash and lasts 10 minutes', function () {
    [$service, $store, $mail] = admin_rig();
    admin_call($service, 'POST', '/admin/code', ['email' => 'owner@example.com']);
    $code = $mail->lastCode();
    ok(!str_contains(json_encode($store->code), $code));
    eq(hash_hmac('sha256', $code, 'secret|admin-code'), $store->code['hash']);
    eq(1_800_000_600, $store->code['expires']);
});

test('admin: the right code signs in once, spaces are tolerated, and it is used up', function () {
    [$service, $store, $mail] = admin_rig();
    admin_call($service, 'POST', '/admin/code', ['email' => 'owner@example.com']);
    $code = $mail->lastCode();
    $r = admin_call($service, 'POST', '/admin/enter', ['code' => substr($code, 0, 3) . ' ' . substr($code, 3) . ' ']);
    eq(303, $r->status);
    eq('/api/admin', $r->headers['Location']);
    eq(null, $store->code, 'used up');
    $again = admin_call($service, 'POST', '/admin/enter', ['code' => $code]);
    eq(401, $again->status);
    ok(!isset($again->headers['Set-Cookie']));
});

test('admin: a wrong, malformed or old code shows the code form again with one line', function () {
    [$service, , $mail, $time] = admin_rig();
    admin_call($service, 'POST', '/admin/code', ['email' => 'owner@example.com']);
    $code = $mail->lastCode();
    $wrong = $code === '000000' ? '000001' : '000000';
    foreach ([$wrong, '12345', '1234567', 'abcdef', ''] as $guess) {
        $r = admin_call($service, 'POST', '/admin/enter', ['code' => $guess]);
        eq(401, $r->status, $guess);
        has('That code is wrong or has expired.', $r->body);
        has('name="code"', $r->body);
        ok(!isset($r->headers['Set-Cookie']));
    }
    $time->now += 600;
    eq(401, admin_call($service, 'POST', '/admin/enter', ['code' => $code])->status, 'older than 10 minutes');
});

test('admin: the old sign-in link paths answer 404', function () {
    [$service, , $mail] = admin_rig();
    $token = str_repeat('a', 64);
    eq(404, admin_call($service, 'POST', '/admin/link', ['email' => 'owner@example.com'])->status);
    eq(404, admin_call($service, 'GET', '/admin/link')->status);
    eq(404, admin_call($service, 'GET', '/admin/enter', query: ['t' => $token])->status);
    eq([], $mail->sent);
    eq(401, admin_call($service, 'POST', '/admin/enter', ['t' => $token])->status, 'a link token is no code');
});

test('admin: code requests are limited per network, 5 in 10 minutes', function () {
    [$service] = admin_rig();
    for ($i = 0; $i < 5; $i++) {
        eq(200, admin_call($service, 'POST', '/admin/code', ['email' => 'a@example.com'])->status);
    }
    eq(429, admin_call($service, 'POST', '/admin/code', ['email' => 'a@example.com'])->status);
    eq(200, admin_call($service, 'POST', '/admin/code', ['email' => 'a@example.com'], ip: '198.51.100.1')->status, 'another network');
});

test('admin: tries are limited per network, 10 in 10 minutes, right or wrong', function () {
    [$service, , $mail] = admin_rig();
    admin_call($service, 'POST', '/admin/code', ['email' => 'owner@example.com']);
    $code = $mail->lastCode();
    $wrong = $code === '000000' ? '000001' : '000000';
    for ($i = 0; $i < 10; $i++) {
        eq(401, admin_call($service, 'POST', '/admin/enter', ['code' => $wrong])->status);
    }
    eq(429, admin_call($service, 'POST', '/admin/enter', ['code' => $code])->status, 'the right code from the same network');
    eq(303, admin_call($service, 'POST', '/admin/enter', ['code' => $code], ip: '198.51.100.1')->status, 'another network');
});

test('admin: 25 wrong tries over all networks use the code up, even the right one fails after', function () {
    [$service, $store, $mail] = admin_rig();
    admin_call($service, 'POST', '/admin/code', ['email' => 'owner@example.com']);
    $code = $mail->lastCode();
    $wrong = $code === '000000' ? '000001' : '000000';
    for ($i = 0; $i < 25; $i++) {
        eq(401, admin_call($service, 'POST', '/admin/enter', ['code' => $wrong], ip: '198.51.100.' . intdiv($i, 5))->status);
    }
    eq(25, $store->code['attempts']);
    eq(401, admin_call($service, 'POST', '/admin/enter', ['code' => $code], ip: '192.0.2.1')->status);
    eq(25, $store->code['attempts'], 'tries past the total are not counted');
});

test('admin: a request while a code is alive keeps that code, sends no mail and gives no fresh tries', function () {
    [$service, $store, $mail] = admin_rig();
    admin_call($service, 'POST', '/admin/code', ['email' => 'owner@example.com']);
    $code = $mail->lastCode();
    $wrong = $code === '000000' ? '000001' : '000000';
    for ($i = 0; $i < 3; $i++) {
        admin_call($service, 'POST', '/admin/enter', ['code' => $wrong], ip: '198.51.100.1');
    }
    $before = $store->code;
    for ($i = 0; $i < 5; $i++) {
        eq(200, admin_call($service, 'POST', '/admin/code', ['email' => 'owner@example.com'], ip: '192.0.2.' . $i)->status);
    }
    eq(1, count($mail->sent), 'no second mail');
    eq($before, $store->code, 'same code, same expiry, tries kept');
    eq(303, admin_call($service, 'POST', '/admin/enter', ['code' => $code])->status, 'the code the admin got still works');
});

test('admin: a code whose mail could not be sent is dropped, so the next request makes a fresh one', function () {
    [, $store] = admin_rig();
    $failing = new class implements Mailer {
        public int $tries = 0;

        public function send(string $to, string $subject, string $text, ?string $html = null): bool
        {
            $this->tries++;
            return false;
        }
    };
    $service = new AdminService($store, $failing, new RateLimiter(new ArrayRateStore(), 'k', 0), 'secret', 'owner@example.com', '/api', 86400, static fn (): int => 1_800_000_000);
    eq(200, admin_call($service, 'POST', '/admin/code', ['email' => 'owner@example.com'])->status);
    eq(1, $failing->tries);
    eq(null, $store->code, 'the unmailed code is gone');
    eq(200, admin_call($service, 'POST', '/admin/code', ['email' => 'owner@example.com'])->status);
    eq(2, $failing->tries, 'the second request tries again at once');
});

test('admin: a failed mail removes only its own code, not a newer one', function () {
    [, $store] = admin_rig();
    $store->putCode('newer', 1_800_000_600, 1_800_000_000);
    $store->deleteCode('older');
    eq('newer', $store->code['hash']);
    $store->deleteCode('newer');
    eq(null, $store->code);
});

test('admin: after a code expired or was used, a new request makes a fresh one', function () {
    [$service, $store, $mail, $time] = admin_rig();
    admin_call($service, 'POST', '/admin/code', ['email' => 'owner@example.com']);
    admin_call($service, 'POST', '/admin/enter', ['code' => '999999'], ip: '198.51.100.1');
    $time->now += 600;
    admin_call($service, 'POST', '/admin/code', ['email' => 'owner@example.com']);
    eq(2, count($mail->sent));
    eq(0, $store->code['attempts']);
    eq(1_800_001_200, $store->code['expires']);
    eq(303, admin_call($service, 'POST', '/admin/enter', ['code' => $mail->lastCode()])->status);
    admin_call($service, 'POST', '/admin/code', ['email' => 'owner@example.com']);
    eq(3, count($mail->sent), 'after sign-in the next request mails again');
});

test('admin: strangers cannot use up anything, whatever their number', function () {
    [$service, $store, $mail] = admin_rig();
    for ($i = 0; $i < 20; $i++) {
        eq(200, admin_call($service, 'POST', '/admin/code', ['email' => "x$i@example.com"], ip: '198.51.100.' . $i)->status);
    }
    eq([], $mail->sent);
    eq(null, $store->code);
    eq(200, admin_call($service, 'POST', '/admin/code', ['email' => 'owner@example.com'], ip: '192.0.2.1')->status);
    eq(1, count($mail->sent), 'the admin still gets a code');
});

test('admin: an IPv6 caller is limited as its /64 network', function () {
    [$service] = admin_rig();
    for ($i = 0; $i < 5; $i++) {
        eq(200, admin_call($service, 'POST', '/admin/code', ['email' => 'a@example.com'], ip: "2001:db8:1:2:$i::$i")->status);
    }
    eq(429, admin_call($service, 'POST', '/admin/code', ['email' => 'a@example.com'], ip: '2001:db8:1:2:ffff::1')->status, 'same /64');
    eq(200, admin_call($service, 'POST', '/admin/code', ['email' => 'a@example.com'], ip: '2001:db8:1:3::1')->status, 'next /64');
});

test('admin: the array store keeps one code, counts wrong tries and uses the right one up', function () {
    $store = new ArrayAdminStore();
    eq(false, $store->tryCode('a', 1), 'no code');
    eq(true, $store->putCode('a', 100, 1));
    eq(false, $store->putCode('b', 200, 50), 'a live code is not replaced');
    eq(false, $store->tryCode('b', 50));
    eq(1, $store->code['attempts']);
    eq(true, $store->tryCode('a', 50));
    eq(false, $store->tryCode('a', 50), 'used up');
    eq(true, $store->putCode('b', 300, 60));
    eq(false, $store->tryCode('b', 300), 'expired exactly now');
    eq(true, $store->putCode('c', 900, 300), 'an expired code is replaced and its tries start again');
    eq(0, $store->code['attempts']);
});

test('admin: the session cookie is HttpOnly, Secure, SameSite=Strict, limited to the page, and stored hashed', function () {
    [$service, $store, $mail] = admin_rig();
    admin_call($service, 'POST', '/admin/code', ['email' => 'owner@example.com']);
    $r = admin_call($service, 'POST', '/admin/enter', ['code' => $mail->lastCode()]);
    $cookie = $r->headers['Set-Cookie'];
    foreach (['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/api/admin', 'Max-Age=86400'] as $part) {
        has($part, $cookie);
    }
    preg_match('~fnx_admin=([a-f0-9]{64})~', $cookie, $m);
    ok(!str_contains(json_encode($store->sessions), $m[1]));
    eq([1_800_086_400], array_values($store->sessions));
});

test('admin: the page is refused without a session and shows the sign-in form', function () {
    [$service] = admin_rig();
    $r = admin_call($service, 'GET', '/admin');
    has('/admin/code', $r->body);
    has('name="email"', $r->body);
    ok(!str_contains($r->body, 'Opens per day'), 'no data');
    $bad = admin_call($service, 'GET', '/admin', cookie: 'fnx_admin=' . str_repeat('b', 64));
    ok(!str_contains($bad->body, 'Opens per day'), 'unknown session');
});

test('admin: a session works for a day and not after', function () {
    [$service, , $mail, $time] = admin_rig();
    $session = admin_sign_in($service, $mail);
    has('<h2>Prices</h2>', admin_call($service, 'GET', '/admin', cookie: 'fnx_admin=' . $session)->body);
    $time->now += 86400;
    ok(!str_contains(admin_call($service, 'GET', '/admin', cookie: 'fnx_admin=' . $session)->body, '<h2>Prices</h2>'));
});

test('admin: signing out ends the session', function () {
    [$service, $store, $mail] = admin_rig();
    $session = admin_sign_in($service, $mail);
    $r = admin_call($service, 'POST', '/admin/logout', cookie: 'fnx_admin=' . $session);
    has('Max-Age=0', $r->headers['Set-Cookie']);
    eq([], $store->sessions);
});

test('admin: the page sends a CSP without scripts and escapes what it prints', function () {
    [$service, $store, $mail, $time] = admin_rig();
    $session = admin_sign_in($service, $mail);
    $store->runs = [['ranAtMs' => $time->now * 1000, 'ok' => false, 'error' => '<b>x</b>']];
    $store->dollar = [['t' => 1_000, 'v' => 148000.0], ['t' => 2_000, 'v' => 149000.0]];
    $store->latest = ['updatedMs' => $time->now * 1000, 'dollar' => 149000.0, 'k21' => null, 'k18' => null];
    $r = admin_call($service, 'GET', '/admin', cookie: 'fnx_admin=' . $session);
    $csp = $r->headers['Content-Security-Policy'];
    has("default-src 'none'", $csp);
    ok(!str_contains($csp, 'script-src') && !str_contains($csp, 'unsafe'), 'no script, no unsafe');
    ok(!str_contains($r->body, '<script'), 'no script tag');
    ok(!str_contains($r->body, '<b>x</b>'), 'escaped');
    has('&lt;b&gt;x&lt;/b&gt;', $r->body);
    has('<svg', $r->body);
    has('no-store', $r->headers['Cache-Control']);
});

test('admin: the dollar line and the timer show on the page', function () {
    [$service, $store, $mail, $time] = admin_rig();
    $session = admin_sign_in($service, $mail);
    $store->dollar = [['t' => 1_000, 'v' => 148000.0], ['t' => 2_000, 'v' => 149000.0]];
    $store->latest = ['updatedMs' => $time->now * 1000, 'dollar' => 149000.0, 'k21' => 495000.0, 'k18' => null];
    $store->runs = [['ranAtMs' => $time->now * 1000, 'ok' => false, 'error' => 'boom'], ['ranAtMs' => ($time->now - 1800) * 1000, 'ok' => true, 'error' => null]];
    $body = admin_call($service, 'GET', '/admin', cookie: 'fnx_admin=' . $session)->body;
    ok(!str_contains($body, 'Opens per day') && !str_contains($body, '<rect'), 'no usage chart');
    has('<polyline', $body);
    has('149,000', $body);
    has('Last run', $body);
    has('failed', $body);
    has('boom', $body);
});

test('admin: the page links to Matomo when its address is set, and to nothing when it is not', function () {
    [$service, , $mail] = admin_rig('https://stats.example.test/');
    $session = admin_sign_in($service, $mail);
    has('<a href="https://stats.example.test/">', admin_call($service, 'GET', '/admin', cookie: 'fnx_admin=' . $session)->body);
    [$bare, , $bareMail] = admin_rig();
    $bareSession = admin_sign_in($bare, $bareMail);
    ok(!str_contains(admin_call($bare, 'GET', '/admin', cookie: 'fnx_admin=' . $bareSession)->body, 'Open Matomo'));
});

test('admin: the Matomo link is made from the tracking address and only if it is https', function () {
    $method = new ReflectionMethod(AdminService::class, 'statsAddress');
    eq('https://stats.example.test/', $method->invoke(null, 'https://stats.example.test/matomo.php'));
    eq('', $method->invoke(null, ''));
    eq('', $method->invoke(null, 'javascript:alert(1)//matomo.php'));
    eq('', $method->invoke(null, 'http://stats.example.test/matomo.php'));
});

test('admin: unknown paths and wrong methods are 404', function () {
    [$service] = admin_rig();
    eq(404, admin_call($service, 'GET', '/admin/enter')->status);
    eq(404, admin_call($service, 'POST', '/admin')->status);
    eq(404, admin_call($service, 'GET', '/admin/other')->status);
});

test('prices cron: a run that reads everything is recorded as ok with no error text', function () {
    $store = new ArrayPricesStore();
    fnx_prices_cron(prices_config(['chan_alpha']), $store, canned(['chan_alpha' => channel_html(GOOD_POSTS)]), 5_000);
    eq([['ranAtMs' => 5_000, 'ok' => true, 'error' => null]], $store->runs);
});

test('prices cron: a run that reads no dollar and no gold is recorded as failed and names the channels', function () {
    $store = new ArrayPricesStore();
    fnx_prices_cron(prices_config(['chan_alpha']), $store, canned([]), 7_000);
    eq(false, $store->runs[0]['ok']);
    has('no dollar price read from: @chan_alpha', $store->runs[0]['error']);
    has('no gold 21 price read from: @chan_alpha', $store->runs[0]['error']);
    $none = new ArrayPricesStore();
    fnx_prices_cron(prices_config([]), $none, canned([]), 7_000);
    has('no channels configured', $none->runs[0]['error']);
});

test('prices cron: a run that reads only some prices is ok and does not note gold that was never read', function () {
    $store = new ArrayPricesStore();
    $post = ["سعر الدولار 100$ = 148,500 دينار"];
    fnx_prices_cron(prices_config(['chan_alpha']), $store, canned(['chan_alpha' => channel_html($post)]), 8_000);
    eq(true, $store->runs[0]['ok']);
    eq(null, $store->runs[0]['error']);
});

test('prices cron: a run that throws is recorded as failed with the text, then thrown again', function () {
    $store = new class implements PricesStore {
        public array $runs = [];

        public function loadState(): array
        {
            throw new RuntimeException('db_down');
        }

        public function saveState(array $state): void
        {
        }

        public function publish(string $body, int $madeAtMs): void
        {
        }

        public function published(): ?string
        {
            return null;
        }

        public function recordRun(int $ranAtMs, bool $ok, ?string $error): void
        {
            $this->runs[] = [$ranAtMs, $ok, $error];
        }
    };
    $thrown = null;
    try {
        fnx_prices_cron(prices_config([]), $store, canned([]), 6_000);
    } catch (RuntimeException $e) {
        $thrown = $e->getMessage();
    }
    eq('db_down', $thrown);
    eq([[6_000, false, 'db_down']], $store->runs);
});

test('prices cron: only the newest 100 runs are kept', function () {
    $store = new ArrayPricesStore();
    for ($i = 1; $i <= 105; $i++) {
        $store->recordRun($i, true, null);
    }
    eq(100, count($store->runs));
    eq(6, $store->runs[0]['ranAtMs']);
});
