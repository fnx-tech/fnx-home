<?php
declare(strict_types=1);

require_once __DIR__ . '/../lib/app.php';
require_once __DIR__ . '/../usage/lib.php';

const USAGE_TOOLS = ['json-formatter', 'image-compressor'];
const USAGE_WIDGETS = ['clock', 'weather'];
const USAGE_LANGS = ['en', 'ar'];
const USAGE_VISITOR = '0123456789abcdef';
const USAGE_MATOMO = 'https://stats.example.test/matomo.php';

function usage_body(array $events, array $over = []): string
{
    return json_encode($over + ['version' => 1, 'visitor' => USAGE_VISITOR, 'events' => $events]);
}

/** Runs the handler with a fake sender; returns the response and what the sender was given. */
function usage_run(string $body, array $server = [], array $headers = []): array
{
    $sent = [];
    $response = fnx_usage_handle(
        make_request('POST', headers: $headers, body: $body, server: $server),
        USAGE_TOOLS, USAGE_WIDGETS, USAGE_LANGS, USAGE_MATOMO, 7,
        static function (string $address, string $payload) use (&$sent): bool {
            $sent[] = [$address, $payload];
            return true;
        },
    );
    return [$response, $sent];
}

/** @return array<int,array<string,string>> the query of each request in a bulk body */
function usage_queries(string $payload): array
{
    $list = json_decode($payload, true, 8, JSON_THROW_ON_ERROR)['requests'];
    return array_map(static function (string $q): array {
        parse_str(ltrim($q, '?'), $out);
        return $out;
    }, $list);
}

test('usage: a good request answers { version, ok } and sends one bulk request to Matomo', function () {
    [$r, $sent] = usage_run(usage_body([['event' => 'tool-opened', 'name' => 'json-formatter', 'from' => 'search'], ['event' => 'widget-added', 'name' => 'clock']]));
    eq(200, $r->status);
    eq(['version' => 1, 'ok' => true], body($r));
    eq('no-store', $r->headers['Cache-Control']);
    eq(1, count($sent));
    eq(USAGE_MATOMO, $sent[0][0]);
    eq(2, count(usage_queries($sent[0][1])));
});

test('usage: each event becomes the Matomo parameters the spec fixes', function () {
    [, $sent] = usage_run(usage_body([['event' => 'tool-opened', 'name' => 'json-formatter', 'from' => 'tools-card']]));
    eq(
        ['idsite' => '7', 'rec' => '1', 'cid' => USAGE_VISITOR, 'url' => 'https://fnx.tools/', 'e_c' => 'tool-opened', 'e_a' => 'tools-card', 'e_n' => 'json-formatter', 'ca' => '1', 'bots' => '1', 'send_image' => '0'],
        usage_queries($sent[0][1])[0],
    );
});

test('usage: e_a is never empty, and e_n is left out when the event has no name', function () {
    [, $sent] = usage_run(usage_body([['event' => 'extension-installed'], ['event' => 'widget-removed', 'name' => 'outside'], ['event' => 'home-opened', 'from' => 'home'], ['event' => 'language', 'from' => 'ar']]));
    $queries = usage_queries($sent[0][1]);
    eq('none', $queries[0]['e_a']);
    ok(!isset($queries[0]['e_n']));
    eq('none', $queries[1]['e_a']);
    eq('outside', $queries[1]['e_n']);
    eq('home', $queries[2]['e_a']);
    eq('ar', $queries[3]['e_a']);
    foreach ($queries as $query) {
        ok($query['e_a'] !== '');
        eq(USAGE_VISITOR, $query['cid']);
        ok(!isset($query['_id']), 'with _id Matomo takes all visitors for one');
    }
});

test('usage: the outgoing request holds neither the address, the user agent nor the language header', function () {
    [, $sent] = usage_run(
        usage_body([['event' => 'home-opened', 'from' => 'normal']]),
        ['REMOTE_ADDR' => '203.0.113.77', 'HTTP_USER_AGENT' => 'SecretBrowser/9'],
        ['User-Agent' => 'SecretBrowser/9', 'Accept-Language' => 'xx-YY', 'X-Forwarded-For' => '198.51.100.9', 'CF-Connecting-IP' => '198.51.100.9'],
    );
    $everything = $sent[0][0] . $sent[0][1];
    foreach (['203.0.113.77', '198.51.100.9', 'SecretBrowser', 'xx-YY'] as $secret) {
        ok(!str_contains($everything, $secret), $secret);
    }
    $query = usage_queries($sent[0][1])[0];
    foreach (['cip', 'ua', 'lang', 'token_auth', 'uadata'] as $key) {
        ok(!isset($query[$key]), $key);
    }
    $source = file_get_contents(__DIR__ . '/../usage/lib.php');
    ok(!str_contains($source, 'REMOTE_ADDR') && !str_contains($source, '->ip()') && !str_contains($source, 'USERAGENT'));
});

test('usage: exactly the keys version, visitor and events are accepted', function () {
    $good = [['event' => 'extension-installed']];
    foreach (['extra key' => usage_body($good, ['day' => '2026-12-22']), 'no visitor' => json_encode(['version' => 1, 'events' => $good]), 'no events' => json_encode(['version' => 1, 'visitor' => USAGE_VISITOR]), 'version 2' => usage_body($good, ['version' => 2]), 'version text' => usage_body($good, ['version' => '1'])] as $name => $body) {
        eq(400, usage_run($body)[0]->status, $name);
    }
});

test('usage: the visitor is exactly 16 lower-case hexadecimal characters', function () {
    $good = [['event' => 'extension-installed']];
    foreach (['short' => '0123456789abcde', 'long' => '0123456789abcdef0', 'upper' => '0123456789ABCDEF', 'not hex' => '0123456789abcdeg', 'empty' => '', 'a word' => 'someone@example.com'] as $name => $visitor) {
        [$r, $sent] = usage_run(usage_body($good, ['visitor' => $visitor]));
        eq(400, $r->status, $name);
        eq([], $sent, $name);
    }
    eq(400, usage_run(usage_body($good, ['visitor' => 1234567890123456]))[0]->status, 'a number');
});

test('usage: 1 to 10 events, none and 11 are refused', function () {
    $one = ['event' => 'extension-installed'];
    eq(400, usage_run(usage_body([]))[0]->status, 'none');
    eq(200, usage_run(usage_body(array_fill(0, 10, $one)))[0]->status, 'ten');
    [$r, $sent] = usage_run(usage_body(array_fill(0, 11, $one)));
    eq(400, $r->status, 'eleven');
    eq([], $sent);
    eq(400, usage_run(usage_body(['a' => $one]))[0]->status, 'events as an object');
    eq(400, usage_run(usage_body($one))[0]->status, 'one event not in a list');
});

test('usage: a tool event needs a known tool and a known from', function () {
    eq(200, usage_run(usage_body([['event' => 'tool-opened', 'name' => 'image-compressor', 'from' => 'visitor-page']]))[0]->status);
    foreach (['unknown tool' => ['name' => 'nope', 'from' => 'search'], 'unknown from' => ['name' => 'json-formatter', 'from' => 'footer'], 'no name' => ['from' => 'search'], 'no from' => ['name' => 'json-formatter'], 'name as list' => ['name' => ['json-formatter'], 'from' => 'search'], 'path' => ['name' => '../x', 'from' => 'search']] as $name => $fields) {
        [$r, $sent] = usage_run(usage_body([['event' => 'tool-opened'] + $fields]));
        eq(400, $r->status, $name);
        eq([], $sent, $name);
    }
});

test('usage: an empty tools list accepts no tool event', function () {
    $r = fnx_usage_handle(make_request('POST', body: usage_body([['event' => 'tool-opened', 'name' => 'json-formatter', 'from' => 'search']])), [], USAGE_WIDGETS, USAGE_LANGS, USAGE_MATOMO, 1, static fn (): bool => true);
    eq(400, $r->status);
});

test('usage: a widget is a listed widget or the name outside, never its own id', function () {
    foreach (['widget-added', 'widget-removed'] as $event) {
        eq(200, usage_run(usage_body([['event' => $event, 'name' => 'weather']]))[0]->status, $event);
        eq(200, usage_run(usage_body([['event' => $event, 'name' => 'outside']]))[0]->status, $event . ' outside');
        eq(400, usage_run(usage_body([['event' => $event, 'name' => 'my-private-widget']]))[0]->status, $event . ' unlisted');
        eq(400, usage_run(usage_body([['event' => $event, 'name' => 'https://example.com/w.js']]))[0]->status, $event . ' address');
        eq(400, usage_run(usage_body([['event' => $event]]))[0]->status, $event . ' no name');
        eq(400, usage_run(usage_body([['event' => $event, 'name' => 'clock', 'from' => 'search']]))[0]->status, $event . ' with from');
    }
});

test('usage: home kinds and languages come from fixed lists', function () {
    foreach (['visitor', 'normal', 'extension', 'home'] as $kind) {
        eq(200, usage_run(usage_body([['event' => 'home-opened', 'from' => $kind]]))[0]->status, $kind);
    }
    eq(400, usage_run(usage_body([['event' => 'home-opened', 'from' => 'other']]))[0]->status);
    eq(400, usage_run(usage_body([['event' => 'home-opened']]))[0]->status);
    eq(400, usage_run(usage_body([['event' => 'home-opened', 'from' => 'home', 'name' => 'x']]))[0]->status);
    eq(200, usage_run(usage_body([['event' => 'language', 'from' => 'ar']]))[0]->status);
    eq(400, usage_run(usage_body([['event' => 'language', 'from' => 'fr']]))[0]->status);
    eq(400, usage_run(usage_body([['event' => 'language']]))[0]->status);
});

test('usage: an unknown event, an extra key or a non-object event is 400 and sends nothing', function () {
    $cases = [
        'unknown event' => [['event' => 'page-view']],
        'no event' => [['name' => 'clock']],
        'event as list' => [['event' => ['x']]],
        'extra key' => [['event' => 'extension-installed', 'text' => 'hello']],
        'a visitor in an event' => [['event' => 'extension-installed', 'visitor' => USAGE_VISITOR]],
        'a string event' => ['extension-installed'],
        'a null event' => [null],
    ];
    foreach ($cases as $name => $events) {
        [$r, $sent] = usage_run(usage_body($events));
        eq(400, $r->status, $name);
        eq('bad_report', body($r)['error'], $name);
        eq([], $sent, $name);
    }
    foreach (['not json' => 'hello', 'empty' => '', 'a list body' => '[1,2]'] as $name => $raw) {
        eq(400, usage_run($raw)[0]->status, $name);
    }
});

test('usage: Matomo down still answers ok', function () {
    $down = static fn (string $a, string $b): bool => false;
    $throws = static function (string $a, string $b): bool {
        throw new RuntimeException('down');
    };
    foreach ([$down, $throws] as $send) {
        $r = fnx_usage_handle(make_request('POST', body: usage_body([['event' => 'extension-installed']])), USAGE_TOOLS, USAGE_WIDGETS, USAGE_LANGS, USAGE_MATOMO, 1, $send);
        eq(200, $r->status);
        eq(['version' => 1, 'ok' => true], body($r));
    }
});

test('usage: without matomo.url the events are accepted and dropped', function () {
    $called = false;
    $r = fnx_usage_handle(make_request('POST', body: usage_body([['event' => 'extension-installed']])), USAGE_TOOLS, USAGE_WIDGETS, USAGE_LANGS, '', 1, static function () use (&$called): bool {
        $called = true;
        return true;
    });
    eq(200, $r->status);
    ok(!$called);
});

test('usage: the Matomo timeout is 2 seconds and nothing is written to a log', function () {
    eq(2, FNX_USAGE_TIMEOUT);
    $source = file_get_contents(__DIR__ . '/../usage/lib.php');
    ok(!str_contains($source, 'error_log') && !str_contains($source, 'file_put_contents'));
});

test('usage: Do Not Track and Global Privacy Control change nothing', function () {
    foreach (['DNT' => '1', 'Sec-GPC' => '1'] as $name => $value) {
        [$r, $sent] = usage_run(usage_body([['event' => 'extension-installed']]), headers: [$name => $value]);
        eq(200, $r->status);
        eq(1, count($sent), $name);
    }
});

test('usage: only POST is answered', function () {
    eq(404, fnx_usage_handle(make_request('GET'), USAGE_TOOLS, USAGE_WIDGETS, USAGE_LANGS)->status);
});

test('usage: the store list gives its widget ids; a missing or broken list gives none', function () {
    $dir = temp_dir();
    file_put_contents("$dir/store.json", json_encode(['storeVersion' => 1, 'widgets' => [['id' => 'exam-calendar'], ['id' => 'Bad Id'], ['id' => 7], 'x']]));
    file_put_contents("$dir/broken.json", '{"widgets":');
    eq(['exam-calendar'], fnx_usage_store_ids("$dir/store.json"));
    eq([], fnx_usage_store_ids("$dir/broken.json"));
    eq([], fnx_usage_store_ids("$dir/none.json"));
});
