<?php
declare(strict_types=1);

/** The `Pdo*` stores against MySQL, each doing what its in-memory fake does. */


test('live rate limit: PdoRateStore counts, restarts after the window and sweeps like ArrayRateStore', function () {
    live_empty_tables();
    $pdo = new PdoRateStore(live_pdo());
    $array = new ArrayRateStore();
    $steps = [['k1', 100, 60], ['k1', 101, 60], ['k2', 101, 60], ['k1', 159, 60], ['k1', 160, 60], ['k1', 161, 60], ['k2', 161, 60]];
    foreach ($steps as $i => [$key, $now, $window]) {
        eq($array->hit($key, $now, $window), $pdo->hit($key, $now, $window), "step $i");
    }
    $pdo->sweep(300);
    $array->sweep(300);
    eq(0, (int) live_pdo()->query('SELECT COUNT(*) FROM rate_limits')->fetchColumn());
    eq([], $array->items);
});

test('live rate limit: RateLimiter over MySQL allows the limit and then answers 429 with Retry-After', function () {
    live_empty_tables();
    $limiter = new RateLimiter(new PdoRateStore(live_pdo()), 'live-test-secret-live-test-secret-0123456789', 0);
    for ($i = 1; $i <= 3; $i++) {
        eq(null, $limiter->guard('b', '203.0.113.9', 3, 600, 1000), "hit $i");
    }
    $limited = $limiter->guard('b', '203.0.113.9', 3, 600, 1010);
    eq(429, $limited?->status);
    eq('590', $limited?->headers['Retry-After']);
    eq(null, $limiter->guard('b', '203.0.113.10', 3, 600, 1010), 'another caller has its own count');
    eq(64, (int) live_pdo()->query('SELECT MAX(CHAR_LENGTH(key_hash)) FROM rate_limits')->fetchColumn());
    eq(0, (int) live_pdo()->query("SELECT COUNT(*) FROM rate_limits WHERE key_hash LIKE '%203.0.113%'")->fetchColumn(), 'no address is stored');
});

test('live rate limit: two connections at once lose no hit and never repeat a count', function () {
    live_empty_tables();
    $now = time();
    $results = live_parallel([
        ['job' => 'rate', 'key' => str_repeat('c', 64), 'now' => $now, 'window' => 600, 'times' => 25],
        ['job' => 'rate', 'key' => str_repeat('c', 64), 'now' => $now, 'window' => 600, 'times' => 25],
    ]);
    $counts = array_merge($results[0]['result'], $results[1]['result']);
    sort($counts);
    eq(range(1, 50), $counts);
    eq(50, (int) live_pdo()->query('SELECT hits FROM rate_limits')->fetchColumn());
});

test('live rate limit: two connections at once on a key that does not exist yet', function () {
    live_empty_tables();
    $now = time();
    for ($round = 0; $round < 8; $round++) {
        $key = str_pad((string) $round, 64, 'd');
        $results = live_parallel([
            ['job' => 'rate', 'key' => $key, 'now' => $now, 'window' => 600, 'times' => 1],
            ['job' => 'rate', 'key' => $key, 'now' => $now, 'window' => 600, 'times' => 1],
            ['job' => 'rate', 'key' => $key, 'now' => $now, 'window' => 600, 'times' => 1],
        ]);
        $counts = array_merge(...array_map(static fn (array $r): array => $r['result'], $results));
        sort($counts);
        eq([1, 2, 3], $counts, "round $round");
    }
});

/** @return array<string,mixed> */
function live_price_state(): array
{
    return [
        'dollar' => ['v' => 148500, 'sources' => [['name' => '@iqborsa', 'url' => 'https://t.me/iqborsa']], 'atMs' => 1_766_253_230_000],
        'k21' => ['v' => 885000.5, 'sources' => [['name' => '@iraqgoldprice', 'url' => 'https://t.me/iraqgoldprice']], 'atMs' => null],
        'k18' => null,
        'coins' => [
            ['id' => 'bitcoin', 'symbol' => 'btc', 'name' => 'Bitcoin', 'usd' => 98000, 'change24h' => 1.234],
            ['id' => 'ethereum', 'symbol' => 'eth', 'name' => 'Ethereum', 'usd' => 3900.25, 'change24h' => -0.8],
        ],
        'updatedAtMs' => 1_766_253_300_000,
        'history' => [
            'dollar' => [['t' => 1_766_000_000_000, 'v' => 148000], ['t' => 1_766_100_000_000, 'v' => 148500.5]],
            'k21' => [['t' => 1_766_000_000_000, 'v' => 880000]],
            'coins' => ['bitcoin' => [['t' => 1_766_000_000_000, 'v' => 97000.12345]], 'ethereum' => [['t' => 1_766_000_000_000, 'v' => 3900.25]]],
        ],
    ];
}

test('live prices: an empty database loads the empty state, publishes nothing and has no run', function () {
    live_empty_tables();
    $store = new PdoPricesStore(live_pdo());
    eq(fnx_prices_empty_state(), $store->loadState());
    eq(null, $store->published());
    eq(null, $store->lastRun());
});

test('live prices: the saved state comes back as it went in, as with ArrayPricesStore', function () {
    live_empty_tables();
    $store = new PdoPricesStore(live_pdo());
    $array = new ArrayPricesStore();
    $state = live_price_state();
    $store->saveState($state);
    $array->saveState($state);
    eq($array->loadState(), $store->loadState());
    // A coin missing from the next state loses its history, a price set to null disappears.
    $next = $state;
    $next['dollar'] = null;
    $next['coins'] = [$state['coins'][0]];
    $next['history']['coins'] = ['bitcoin' => $state['history']['coins']['bitcoin']];
    $store->saveState($next);
    $array->saveState($next);
    eq($array->loadState(), $store->loadState());
    $loaded = $store->loadState();
    eq(null, $loaded['dollar']);
    eq(['bitcoin'], array_keys($loaded['history']['coins']));
});

test('live prices: published body is replaced, an empty body counts as none, Arabic text survives', function () {
    live_empty_tables();
    $store = new PdoPricesStore(live_pdo());
    $store->publish('{"version":1,"x":"دينار"}', 5);
    eq('{"version":1,"x":"دينار"}', $store->published());
    $store->publish('{"version":1,"y":2}', 6);
    eq('{"version":1,"y":2}', $store->published());
    eq(1, (int) live_pdo()->query('SELECT COUNT(*) FROM prices_published')->fetchColumn());
    $store->publish('', 7);
    eq(null, $store->published());
    $big = '{"version":1,"pad":"' . str_repeat('x', 200_000) . '"}';
    $store->publish($big, 8);
    eq($big, $store->published(), 'a body over 64 KB');
});

test('live prices: runs are noted, the newest is last, only 100 stay, a long Arabic error fits', function () {
    live_empty_tables();
    $store = new PdoPricesStore(live_pdo());
    $array = new ArrayPricesStore();
    foreach ([[1000, true, null], [2000, false, 'boom']] as [$at, $ok, $error]) {
        $store->recordRun($at, $ok, $error);
        $array->recordRun($at, $ok, $error);
    }
    eq($array->lastRun(), $store->lastRun());
    for ($i = 3; $i <= 130; $i++) {
        $store->recordRun($i * 1000, true, null);
    }
    eq(100, (int) live_pdo()->query('SELECT COUNT(*) FROM prices_cron_runs')->fetchColumn());
    eq(['ranAtMs' => 130000, 'ok' => true], $store->lastRun());
    eq(31000, (int) live_pdo()->query('SELECT MIN(ran_at_ms) FROM prices_cron_runs')->fetchColumn(), 'the oldest 30 went');
    $error = mb_substr(str_repeat('لا سعر دولار ', 60), 0, 500);
    $store->recordRun(999000, false, $error);
    eq($error, (string) live_pdo()->query('SELECT error FROM prices_cron_runs ORDER BY id DESC LIMIT 1')->fetchColumn());
});

test('live prices: the refresh lock is taken by one connection, freed by unlock and by closing the connection', function () {
    $a = new PdoPricesStore(live_pdo());
    $b = new PdoPricesStore(live_pdo());
    eq(true, $a->tryLock());
    eq(false, $b->tryLock());
    $a->unlock();
    eq(true, $b->tryLock());
    eq(false, $a->tryLock());
    unset($b);
    gc_collect_cycles();
    eq(true, $a->tryLock(), 'the lock of a closed connection is free');
    $a->unlock();
});

test('live prices: stores built from one config share its connection, so the lock and the work after it stay together', function () {
    $config = live_config();
    $a = new PdoPricesStore($config->pdo());
    $b = new PdoPricesStore($config->pdo());
    $other = new PdoPricesStore(live_pdo());
    eq(true, $a->tryLock());
    eq(false, $other->tryLock(), 'another connection is refused while this one holds it');
    $a->recordRun(1_000_000, true, null);
    eq(1_000_000, (int) $config->pdo()->query('SELECT MAX(ran_at_ms) FROM prices_cron_runs')->fetchColumn());
    $b->unlock();
    eq(true, $other->tryLock(), 'the lock the first store took is released through the same connection');
    $other->unlock();
});

test('live prices: two processes at once, exactly one gets the lock', function () {
    for ($round = 0; $round < 3; $round++) {
        $results = live_parallel([['job' => 'lock', 'hold_ms' => 900], ['job' => 'lock', 'hold_ms' => 900], ['job' => 'lock', 'hold_ms' => 900]]);
        $got = array_map(static fn (array $r): bool => $r['result']['got'], $results);
        eq(1, count(array_filter($got)), 'round ' . $round);
    }
});

/** @return callable(string):?string */
function live_canned(array $pages): callable
{
    return static function (string $url) use ($pages): ?string {
        foreach ($pages as $part => $page) {
            if (str_contains($url, $part)) {
                return $page;
            }
        }
        return null;
    };
}

test('live prices: a whole cron run over MySQL publishes the same body as over ArrayPricesStore', function () {
    live_empty_tables();
    $config = new Config(['prices' => ['telegram_channels' => ['iqborsa' => ['dollar'], 'iraqgoldprice' => ['gold']], 'stablecoins' => ['tether']]]);
    $now = (int) (new DateTimeImmutable('2026-12-20T20:00:00Z'))->format('Uv');
    $coins = json_encode([
        ['id' => 'bitcoin', 'symbol' => 'btc', 'name' => 'Bitcoin', 'current_price' => 98000, 'price_change_percentage_24h' => 1.234],
        ['id' => 'tether', 'symbol' => 'usdt', 'name' => 'Tether', 'current_price' => 1.0, 'price_change_percentage_24h' => 0.0],
        ['id' => 'ethereum', 'symbol' => 'eth', 'name' => 'Ethereum', 'current_price' => 3900.5, 'price_change_percentage_24h' => -0.8],
    ]);
    $fetch = live_canned([
        'iqborsa' => (string) file_get_contents(__DIR__ . '/../fixtures/iqborsa.html'),
        'iraqgoldprice' => (string) file_get_contents(__DIR__ . '/../fixtures/iraqgoldprice.html'),
        'coins/markets' => $coins,
        'market_chart' => json_encode(['prices' => [[$now - 86_400_000, 97000.5], [$now - 43_200_000, 97500]]]),
    ]);
    $mysql = new PdoPricesStore(live_pdo());
    $array = new ArrayPricesStore();
    fnx_prices_cron($config, $mysql, $fetch, $now);
    fnx_prices_cron($config, $array, $fetch, $now);
    eq($array->published(), $mysql->published());
    eq($array->loadState(), $mysql->loadState());
    eq($array->lastRun(), $mysql->lastRun());
    // The second run, an hour later, over what the first one stored.
    fnx_prices_cron($config, $mysql, $fetch, $now + 3_600_000);
    fnx_prices_cron($config, $array, $fetch, $now + 3_600_000);
    eq($array->published(), $mysql->published());
    eq($array->loadState(), $mysql->loadState());
    $answer = json_decode((string) $mysql->published(), true);
    eq(168450, $answer['dollar']['iqdPer100']);
    eq(885000, $answer['gold']['k21']);
});

test('live prices: fnx_prices_serve over MySQL waits for the first refresh, then serves at once and refreshes after', function () {
    live_empty_tables();
    $config = new Config(['prices' => ['telegram_channels' => ['iqborsa' => ['dollar']]]]);
    $page = (string) file_get_contents(__DIR__ . '/../fixtures/iqborsa.html');
    $store = new PdoPricesStore(live_pdo());
    $now = (int) (new DateTimeImmutable('2026-12-20T20:00:00Z'))->format('Uv');
    $get = new Request('GET', '/prices', [], [], '');
    $queued = [];
    $defer = static function (callable $job) use (&$queued): void {
        $queued[] = $job;
    };
    $first = fnx_prices_serve($config, $get, $store, live_canned(['iqborsa' => $page]), $now, $defer);
    eq(200, $first->status);
    eq(0, count($queued));
    eq(168450, json_decode($first->body, true)['dollar']['iqdPer100']);
    $second = fnx_prices_serve($config, $get, $store, live_canned([]), $now + 25 * 60_000, $defer);
    eq($first->body, $second->body);
    eq(1, count($queued), 'an old answer queues one refresh');
    $queued[0]();
    eq(false, $store->lastRun()['ok'], 'a refresh that read nothing is noted failed');
    eq($first->body, (new PdoPricesStore(live_pdo()))->published(), 'and the answer stays');
});

test('live prices: the real CoinGecko answer is read by fnx_fetch_simple and parsed (one request, only with FNX_TEST_ALLOW_COINGECKO=1)', function () {
    if (getenv('FNX_TEST_ALLOW_COINGECKO') !== '1') {
        return;
    }
    $json = fnx_fetch_simple('https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=20&page=1&sparkline=false&price_change_percentage=24h');
    ok($json !== null, 'CoinGecko did not answer 200');
    $coins = fnx_parse_coins((string) $json, ['tether', 'usd-coin'], 3);
    eq(3, count($coins));
    foreach ($coins as $coin) {
        ok($coin['id'] !== '' && $coin['usd'] > 0, 'coin ' . $coin['id']);
    }
});

test('live backup: codes are stored, tried, replaced, deleted and the expired ones swept', function () {
    live_empty_tables();
    $now = time();
    $real = new PdoBackupStore(live_pdo());
    $hash = str_repeat('e', 64);
    $one = str_repeat('1', 64);
    $two = str_repeat('2', 64);
    foreach ([$real] as $store) {
        $name = 'mysql';
        eq(null, $store->getCode($hash), $name);
        eq(false, $store->tryCode($hash, $one, $now), "$name: no code");
        eq(true, $store->putCode($hash, $one, $now + 600, $now), $name);
        eq(['codeHash' => $one, 'expiresAt' => $now + 600, 'attempts' => 0], $store->getCode($hash), $name);
        eq(false, $store->tryCode($hash, $two, $now), "$name: wrong");
        eq(false, $store->tryCode($hash, $two, $now), "$name: wrong");
        eq(2, $store->getCode($hash)['attempts'], $name);
        eq(false, $store->putCode($hash, $two, $now + 700, $now + 1), "$name: a live code is not replaced");
        eq(['codeHash' => $one, 'expiresAt' => $now + 600, 'attempts' => 2], $store->getCode($hash), "$name: code, expiry and tries stay");
        eq(true, $store->tryCode($hash, $one, $now + 2), "$name: the right code");
        eq(2, $store->getCode($hash)['attempts'], "$name: the right code is not counted as a wrong try");
        for ($n = 0; $n < FNX_CODE_TRIES - 2; $n++) {
            $store->tryCode($hash, $two, $now + 3);
        }
        eq(false, $store->tryCode($hash, $one, $now + 3), "$name: the right code after all the tries");
        eq(false, $store->putCode($hash, $two, $now + 900, $now + 4), "$name: a locked code is not replaced");
        eq($one, $store->getCode($hash)['codeHash'], $name);
        $store->deleteCode($hash, $two);
        eq($one, $store->getCode($hash)['codeHash'], "$name: deleting another code leaves this one");
        eq(true, $store->putCode($hash, $one, $now + 1300, $now + 701), "$name: after it expired a new code is fresh");
        eq(['codeHash' => $one, 'expiresAt' => $now + 1300, 'attempts' => 0], $store->getCode($hash), $name);
        eq(false, $store->tryCode($hash, $one, $now + 1300), "$name: expired exactly now");
        $store->deleteCode($hash);
        eq(null, $store->getCode($hash), $name);
    }
    $old = str_repeat('f', 64);
    live_pdo()->exec("INSERT INTO backup_codes (email_hash, code_hash, expires_at, attempts) VALUES ('$old', '" . str_repeat('3', 64) . "', 5, 0)");
    $real->putCode(str_repeat('9', 64), str_repeat('4', 64), $now + 600, $now);
    eq(null, $real->getCode($old), 'an expired code goes on the next write');
});

test('live backup: guesses at one code from many connections at once use up at most 25 tries', function () {
    live_empty_tables();
    $hash = str_repeat('b', 64);
    (new PdoBackupStore(live_pdo()))->putCode($hash, str_repeat('1', 64), time() + 600, time());
    $jobs = [];
    for ($i = 0; $i < 8; $i++) {
        $jobs[] = ['job' => 'trycode', 'hash' => $hash, 'guess' => str_repeat((string) (2 + $i % 2), 64), 'times' => 4, 'now' => time()];
    }
    $results = live_parallel($jobs);
    eq(0, count(array_filter(array_merge(...array_map(static fn (array $r): array => $r['result'], $results)))), 'no guess was right');
    eq(FNX_CODE_TRIES, (int) live_pdo()->query('SELECT attempts FROM backup_codes')->fetchColumn(), 'the count stops at 25, with none lost');
    $right = live_parallel([['job' => 'trycode', 'hash' => $hash, 'guess' => str_repeat('1', 64), 'times' => 1, 'now' => time()]]);
    eq([false], $right[0]['result'], 'the right code after 25 tries is refused');
});

test('live rate limit: addresses in one IPv6 /64 share one count over MySQL, IPv4 stays whole', function () {
    live_empty_tables();
    $limiter = new RateLimiter(new PdoRateStore(live_pdo()), 'live-test-secret-live-test-secret-0123456789', 0);
    $network = static fn (string $ip): ?string => (new Request('GET', '/', [], [], '', false, ['REMOTE_ADDR' => $ip]))->network();
    eq(null, $limiter->guard('b', $network('2001:db8:1:2::1'), 2, 600, 1000));
    eq(null, $limiter->guard('b', $network('2001:db8:1:2:ffff:eeee:dddd:cccc'), 2, 600, 1000));
    eq(429, $limiter->guard('b', $network('2001:db8:1:2:1::7'), 2, 600, 1001)?->status);
    eq(null, $limiter->guard('b', $network('2001:db8:1:3::1'), 2, 600, 1001), 'the next /64');
    eq(null, $limiter->guard('b', $network('203.0.113.1'), 2, 600, 1001));
    eq(null, $limiter->guard('b', $network('203.0.113.2'), 2, 600, 1001), 'IPv4 addresses are separate');
});

test('live backup: accounts, sessions and snapshots behave as the fake does', function () {
    live_empty_tables();
    $store = new PdoBackupStore(live_pdo());
    $email = str_repeat('a', 64);
    eq(null, $store->findAccount($email));
    $id = $store->accountFor($email, 1000);
    ok($id > 0);
    eq($id, $store->accountFor($email, 2000), 'the same hash is the same account');
    eq($id, $store->findAccount($email));
    $other = $store->accountFor(str_repeat('b', 64), 1000);
    ok($other !== $id);

    $now = time();
    $store->createSession(str_repeat('s', 64), $id, $now + 100);
    eq($id, $store->sessionAccount(str_repeat('s', 64), $now));
    eq(null, $store->sessionAccount(str_repeat('s', 64), $now + 100), 'expired exactly now');
    eq(null, $store->sessionAccount(str_repeat('t', 64), $now));
    live_pdo()->exec("INSERT INTO backup_sessions (token_hash, account_id, expires_at) VALUES ('" . str_repeat('u', 64) . "', $id, 5)");
    $store->createSession(str_repeat('v', 64), $id, $now + 100);
    eq(0, (int) live_pdo()->query("SELECT COUNT(*) FROM backup_sessions WHERE token_hash = '" . str_repeat('u', 64) . "'")->fetchColumn(), 'an expired session is swept');

    eq([], $store->snapshots($id));
    eq(100, $store->addSnapshotWithinQuota($id, str_repeat('1', 32), 10, 100, 300));
    eq(250, $store->addSnapshotWithinQuota($id, str_repeat('2', 32), 20, 150, 300));
    eq(null, $store->addSnapshotWithinQuota($id, str_repeat('3', 32), 30, 51, 300), 'over the quota by one byte');
    eq(300, $store->addSnapshotWithinQuota($id, str_repeat('4', 32), 30, 50, 300), 'exactly the quota');
    eq(null, $store->addSnapshotWithinQuota($other, str_repeat('3', 32), 30, 301, 300));
    eq(
        [['id' => str_repeat('4', 32), 'createdAt' => 30, 'bytes' => 50], ['id' => str_repeat('2', 32), 'createdAt' => 20, 'bytes' => 150], ['id' => str_repeat('1', 32), 'createdAt' => 10, 'bytes' => 100]],
        $store->snapshots($id),
        'newest first',
    );
    eq(['id' => str_repeat('2', 32), 'createdAt' => 20, 'bytes' => 150], $store->snapshot($id, str_repeat('2', 32)));
    eq(null, $store->snapshot($other, str_repeat('2', 32)), "another account's snapshot is not found");
    eq(false, $store->deleteSnapshot($other, str_repeat('2', 32)));
    eq(true, $store->deleteSnapshot($id, str_repeat('2', 32)));
    eq(false, $store->deleteSnapshot($id, str_repeat('2', 32)));

    $store->putCode($email, str_repeat('c', 64), time() + 600, time());
    $gone = $store->deleteAccount($id);
    sort($gone);
    eq([str_repeat('1', 32), str_repeat('4', 32)], $gone);
    eq(null, $store->findAccount($email));
    eq(null, $store->sessionAccount(str_repeat('s', 64), $now));
    eq(null, $store->getCode($email), 'its pending code goes too');
    eq([], $store->snapshots($id));
    eq($other, $store->findAccount(str_repeat('b', 64)), 'the other account stays');
});

test('live backup: two uploads at once never go over the quota', function () {
    live_empty_tables();
    $store = new PdoBackupStore(live_pdo());
    for ($round = 0; $round < 5; $round++) {
        $account = $store->accountFor(str_pad((string) $round, 64, 'q'), 1);
        $jobs = [];
        foreach ([0, 1, 2, 3] as $n) {
            $jobs[] = ['job' => 'upload', 'account' => $account, 'id' => str_pad($round . $n, 32, 'a'), 'now' => 10 + $n, 'bytes' => 60, 'quota' => 100];
        }
        $results = live_parallel($jobs);
        $wins = array_values(array_filter(array_map(static fn (array $r): ?int => $r['result']['used'], $results), static fn (?int $u): bool => $u !== null));
        eq([60], $wins, "round $round: one upload wins");
        eq(60, array_sum(array_column($store->snapshots($account), 'bytes')));
    }
    // Room for two of four: the others are refused, none half-written.
    $account = $store->accountFor(str_repeat('z', 64), 1);
    $jobs = [];
    foreach ([0, 1, 2, 3] as $n) {
        $jobs[] = ['job' => 'upload', 'account' => $account, 'id' => str_pad((string) $n, 32, 'b'), 'now' => 10, 'bytes' => 40, 'quota' => 100];
    }
    $used = array_map(static fn (array $r): ?int => $r['result']['used'], live_parallel($jobs));
    $wins = array_filter($used, static fn (?int $u): bool => $u !== null);
    sort($wins);
    eq([40, 80], array_values($wins));
});

test('live admin: the one code is stored, tried, used up, kept while alive and renewed after it expired, as the fake does', function () {
    live_empty_tables();
    $now = time();
    foreach ([new PdoAdminStore(live_pdo()), new ArrayAdminStore()] as $s) {
        $name = $s::class;
        eq(false, $s->tryCode('aaa', $now), "$name: no code");
        eq(true, $s->putCode('aaa', $now + 600, $now), $name);
        eq(false, $s->putCode('bbb', $now + 900, $now + 1), "$name: a live code is not replaced");
        eq(false, $s->tryCode('bbb', $now + 1), "$name: wrong");
        eq(true, $s->tryCode('aaa', $now + 2), "$name: the right code");
        eq(false, $s->tryCode('aaa', $now + 2), "$name: used up");
        eq(true, $s->putCode('bbb', $now + 700, $now + 3), "$name: a used code leaves room for a new one");
        eq(false, $s->tryCode('bbb', $now + 700), "$name: expired exactly now");
        eq(true, $s->putCode('ccc', $now + 1400, $now + 700), "$name: an expired code is replaced");
        for ($n = 0; $n < FNX_ADMIN_CODE_TRIES; $n++) {
            $s->tryCode('bbb', $now + 701);
        }
        eq(false, $s->tryCode('ccc', $now + 701), "$name: the right code after all the tries");
        eq(false, $s->putCode('ddd', $now + 1500, $now + 702), "$name: a locked code is not replaced");
        eq(true, $s->putCode('ddd', $now + 2100, $now + 1400), "$name: after it expired the tries start again");
        eq(true, $s->tryCode('ddd', $now + 1401), $name);
    }
    eq(0, (int) live_pdo()->query('SELECT COUNT(*) FROM admin_codes')->fetchColumn(), 'the used code row is gone');
});

test('live admin: guesses at the code from many connections at once use up at most 25 tries, and the right one wins once', function () {
    live_empty_tables();
    $right = str_repeat('1', 64);
    (new PdoAdminStore(live_pdo()))->putCode(str_repeat('2', 64), time() + 600, time());
    $jobs = [];
    for ($i = 0; $i < 8; $i++) {
        $jobs[] = ['job' => 'admintry', 'hash' => str_repeat('3', 64), 'times' => 4, 'now' => time()];
    }
    $results = live_parallel($jobs);
    eq(0, count(array_filter(array_merge(...array_map(static fn (array $r): array => $r['result'], $results)))), 'no guess was right');
    eq(FNX_ADMIN_CODE_TRIES, (int) live_pdo()->query('SELECT attempts FROM admin_codes')->fetchColumn(), 'the count stops at 25, with none lost');

    live_empty_tables();
    (new PdoAdminStore(live_pdo()))->putCode($right, time() + 600, time());
    $results = live_parallel([
        ['job' => 'admintry', 'hash' => $right, 'times' => 1, 'now' => time()],
        ['job' => 'admintry', 'hash' => $right, 'times' => 1, 'now' => time()],
        ['job' => 'admintry', 'hash' => $right, 'times' => 1, 'now' => time()],
    ]);
    eq(1, count(array_filter(array_merge(...array_map(static fn (array $r): array => $r['result'], $results)))), 'the code is used once');
});

test('live admin: two requests for a code at once store one', function () {
    live_empty_tables();
    $first = new PdoAdminStore(live_pdo());
    $second = new PdoAdminStore(live_config()->pdo());
    $stored = [$first->putCode('a', time() + 600, time()), $second->putCode('b', time() + 600, time())];
    eq([true, false], $stored);
    eq('a', (string) live_pdo()->query('SELECT code_hash FROM admin_codes')->fetchColumn());
});

test('live admin: sessions, dollar history, latest prices and timer runs read back as the fake gives them', function () {
    live_empty_tables();
    $store = new PdoAdminStore(live_pdo());
    $now = time();
    $store->createSession('tok1', $now + 100);
    eq(true, $store->sessionValid('tok1', $now));
    eq(false, $store->sessionValid('tok1', $now + 100));
    $store->deleteSession('tok1');
    eq(false, $store->sessionValid('tok1', $now));
    live_pdo()->exec("INSERT INTO admin_sessions (token_hash, expires_at) VALUES ('old', 5)");
    $store->createSession('tok2', $now + 100);
    eq(0, (int) live_pdo()->query("SELECT COUNT(*) FROM admin_sessions WHERE token_hash = 'old'")->fetchColumn());

    eq(null, $store->latestPrices());
    eq(null, $store->publishedAtMs());
    eq([], $store->cronRuns(10));
    $prices = new PdoPricesStore(live_pdo());
    $prices->saveState(live_price_state());
    $prices->publish('{"version":1}', 1_766_253_400_000);
    for ($i = 1; $i <= 12; $i++) {
        $prices->recordRun($i * 1000, $i % 2 === 0, $i === 12 ? 'خطأ' : null);
    }
    eq(['updatedMs' => 1_766_253_300_000, 'dollar' => 148500.0, 'k21' => 885000.5, 'k18' => null], $store->latestPrices());
    eq(1_766_253_400_000, $store->publishedAtMs());
    eq([['t' => 1_766_000_000_000, 'v' => 148000.0], ['t' => 1_766_100_000_000, 'v' => 148500.5]], $store->dollarHistory());
    $runs = $store->cronRuns(10);
    eq(10, count($runs));
    eq(['ranAtMs' => 12000, 'ok' => true, 'error' => 'خطأ'], $runs[0]);
    eq(3000, $runs[9]['ranAtMs']);
});

test('live visitor: DB-IP lookup finds IPv4, IPv6, range edges and gaps', function () {
    live_empty_tables();
    $pdo = live_pdo();
    $put = static function (string $table, string $start, string $end, array $more) use ($pdo): void {
        $columns = $table === 'dbip_city' ? '(ip_start, ip_end, country, city)' : '(ip_start, ip_end, provider)';
        $marks = $table === 'dbip_city' ? '?, ?, ?, ?' : '?, ?, ?';
        $statement = $pdo->prepare("INSERT INTO $table $columns VALUES ($marks)");
        $statement->bindValue(1, fnx_pack_ip($start), PDO::PARAM_LOB);
        $statement->bindValue(2, fnx_pack_ip($end), PDO::PARAM_LOB);
        foreach ($more as $i => $value) {
            $statement->bindValue($i + 3, $value);
        }
        $statement->execute();
    };
    $put('dbip_city', '81.0.0.0', '81.0.0.255', ['IQ', 'Baghdad']);
    $put('dbip_city', '81.0.2.0', '81.0.2.255', ['TR', 'İstanbul']);
    $put('dbip_city', '2001:db8::', '2001:db8::ffff', ['DE', 'Köln']);
    $put('dbip_city', '2001:db9::', '2001:db9::ffff', ['xx', '']);
    $put('dbip_asn', '81.0.0.0', '81.0.255.255', ['Earthlink Telecom']);
    $put('dbip_asn', '2001:db8::', '2001:db8:ffff:ffff:ffff:ffff:ffff:ffff', ['Provider ٢']);
    $geo = new PdoGeoLookup($pdo);
    $at = static fn (string $ip): array => $geo->lookup((string) fnx_pack_ip($ip));
    eq(['country' => 'IQ', 'city' => 'Baghdad', 'provider' => 'Earthlink Telecom'], $at('81.0.0.1'));
    eq(['country' => 'IQ', 'city' => 'Baghdad', 'provider' => 'Earthlink Telecom'], $at('81.0.0.0'), 'first address of a range');
    eq(['country' => 'IQ', 'city' => 'Baghdad', 'provider' => 'Earthlink Telecom'], $at('81.0.0.255'), 'last address of a range');
    eq(['provider' => 'Earthlink Telecom'], $at('81.0.1.7'), 'a gap between city ranges: the provider only');
    eq(['country' => 'TR', 'city' => 'İstanbul', 'provider' => 'Earthlink Telecom'], $at('81.0.2.9'));
    eq([], $at('80.0.0.1'), 'before every range');
    eq([], $at('82.0.0.1'), 'after every range');
    eq(['country' => 'DE', 'city' => 'Köln', 'provider' => 'Provider ٢'], $at('2001:db8::1'));
    eq([], $at('2001:db8:1::1') === [] ? [] : array_diff_key($at('2001:db8:1::1'), ['provider' => 1]), 'IPv6 gap: no city');
    eq([], $at('2001:db9::5'), 'a lower-case country code is dropped, an empty city too');
    eq([], $at('::1'));
    // The whole answer.
    $request = new Request('GET', '/visitor', [], ['user-agent' => 'live-test', 'cookie' => 'secret=1'], '', false, ['REMOTE_ADDR' => '81.0.0.77']);
    $body = json_decode(fnx_visitor_answer($request, $geo)->body, true);
    eq(['version' => 1, 'ip' => '81.0.0.77', 'ipVersion' => 4, 'country' => 'IQ', 'city' => 'Baghdad', 'provider' => 'Earthlink Telecom', 'headers' => [['name' => 'User-Agent', 'value' => 'live-test']], 'credit' => FNX_VISITOR_CREDIT], $body);
});

test('live visitor: visitor/import.php loads a city and an asn file into MySQL and replaces old rows', function () {
    live_empty_tables();
    $dir = sys_get_temp_dir() . '/fnxlive-' . bin2hex(random_bytes(4));
    mkdir($dir);
    $config = $dir . '/config.php';
    file_put_contents($config, '<?php return ' . var_export([
        'secret' => 'live-test-secret-live-test-secret-0123456789',
        'db' => ['dsn' => (string) getenv('FNX_TEST_DB_DSN'), 'user' => (string) getenv('FNX_TEST_DB_USER'), 'pass' => (string) getenv('FNX_TEST_DB_PASS')],
    ], true) . ';');
    file_put_contents($dir . '/city.csv', "81.0.0.0,81.0.0.255,AS,IQ,Baghdad,Baghdad,33.3,44.4\n\"2001:db8::\",\"2001:db8::ffff\",EU,DE,Hesse,\"Frankfurt, am Main\",1,2\nbad,line,x,y,z,w\n");
    file_put_contents($dir . '/asn.csv', "81.0.0.0,81.0.255.255,12345,Earthlink\n");
    $run = static function (string $kind, string $file) use ($config): string {
        $command = 'FNX_CONFIG=' . escapeshellarg($config) . ' php ' . escapeshellarg(__DIR__ . '/../../visitor/import.php') . ' ' . $kind . ' ' . escapeshellarg($file) . ' 2>&1';
        return (string) shell_exec($command);
    };
    eq("2 rows loaded into dbip_city\n", $run('city', $dir . '/city.csv'));
    eq("1 rows loaded into dbip_asn\n", $run('asn', $dir . '/asn.csv'));
    $geo = new PdoGeoLookup(live_pdo());
    eq(['country' => 'DE', 'city' => 'Frankfurt, am Main'], $geo->lookup((string) fnx_pack_ip('2001:db8::5')));
    eq(['country' => 'IQ', 'city' => 'Baghdad', 'provider' => 'Earthlink'], $geo->lookup((string) fnx_pack_ip('81.0.0.9')));
    file_put_contents($dir . '/city.csv', "9.9.9.0,9.9.9.255,NA,US,x,Austin,1,2\n");
    eq("1 rows loaded into dbip_city\n", $run('city', $dir . '/city.csv'));
    eq(1, (int) live_pdo()->query('SELECT COUNT(*) FROM dbip_city')->fetchColumn(), 'the old rows are replaced');
    array_map('unlink', glob($dir . '/*') ?: []);
    rmdir($dir);
});

test('live mail: PhpMailer hands the mail to sendmail with an encoded Arabic subject and a UTF-8 body', function () {
    $dir = sys_get_temp_dir() . '/fnxlive-mail-' . bin2hex(random_bytes(4));
    mkdir($dir);
    $results = live_parallel([[
        'job' => 'mail', 'from' => 'noreply@fnx.tools', 'to' => 'person@example.com',
        'subject' => 'fnx.tools backup code / رمز النسخ الاحتياطي في fnx.tools', 'text' => "رمز: 123456\nline two\n",
    ]], '-d ' . escapeshellarg('sendmail_path=cat > ' . $dir . '/m-$$.eml'));
    eq(true, $results[0]['result']['sent']);
    $files = glob($dir . '/*.eml') ?: [];
    eq(1, count($files));
    $mail = (string) file_get_contents($files[0]);
    has('From: noreply@fnx.tools', $mail);
    has('To: person@example.com', $mail);
    has('Content-Type: text/plain; charset=UTF-8', $mail);
    has('Subject: fnx.tools backup code / =?UTF-8?B?', $mail);
    ok(!preg_match('~^Subject:[^\r\n]*[\x80-\xff]~m', $mail), 'the subject header holds no raw 8-bit bytes');
    has("رمز: 123456\nline two", $mail);
    array_map('unlink', $files);
    rmdir($dir);
});

test('live rate limit: usage, visitor and announcements are limited per network from their config, with room by default', function () {
    live_empty_tables();
    $request = static fn (string $ip): Request => new Request('GET', '/', [], [], '', false, ['REMOTE_ADDR' => $ip]);
    $tight = live_config(['usage' => ['limit' => 2, 'window' => 600]]);
    eq(null, fnx_rate_guard($tight, $request('2001:db8:7:7::1'), 'usage', 'usage', 1500, 600));
    eq(null, fnx_rate_guard($tight, $request('2001:db8:7:7::2'), 'usage', 'usage', 1500, 600));
    $over = fnx_rate_guard($tight, $request('2001:db8:7:7:5::3'), 'usage', 'usage', 1500, 600);
    eq(429, $over?->status);
    ok((int) $over->headers['Retry-After'] > 0);
    eq(null, fnx_rate_guard($tight, $request('2001:db8:7:8::1'), 'usage', 'usage', 1500, 600), 'another network');
    eq(null, fnx_rate_guard($tight, $request('2001:db8:7:7::1'), 'visitor', 'visitor', 600, 600), 'each endpoint counts alone');

    $config = live_config();
    for ($i = 0; $i < 300; $i++) {
        eq(null, fnx_rate_guard($config, $request('198.51.100.1'), 'announcements', 'announcements', 600, 600), "call $i behind one address");
    }
});
