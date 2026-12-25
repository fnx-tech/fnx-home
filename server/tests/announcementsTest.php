<?php
declare(strict_types=1);

require_once __DIR__ . '/../lib/app.php';
require_once __DIR__ . '/../announcements/lib.php';

function good_item(array $over = []): array
{
    return $over + [
        'id' => 'a1', 'date' => '2026-10-22',
        'title' => ['en' => 'Hello', 'ar' => 'مرحبا'], 'body' => ['en' => 'Body'],
    ];
}

function file_text(array $items): string
{
    return json_encode(['items' => $items], JSON_UNESCAPED_UNICODE);
}

test('announcements: the shipped sample file is valid', function () {
    $doc = json_decode((string) file_get_contents(__DIR__ . '/../announcements/announcements.sample.json'), true);
    eq([], fnx_announcements_validate($doc)['errors']);
});

test('announcements: a full item passes and keeps only the contract keys', function () {
    $item = [
        'id' => 'a1', 'date' => '2026-10-22', 'title' => ['en' => 'Hello', 'ar' => 'مرحبا'], 'body' => ['en' => 'Body'],
        'link' => 'https://fnx.tools/news', 'endDate' => '2026-12-31', 'pinned' => true,
    ];
    $r = fnx_announcements_validate(['version' => 1, 'items' => [$item]]);
    eq([], $r['errors']);
    eq([$item], $r['items']);
});

test('announcements: each rule is checked', function () {
    $bad = [
        'no id' => good_item(['id' => '']),
        'id with space' => good_item(['id' => 'a b']),
        'bad day' => good_item(['date' => '2026-02-31']),
        'day shape' => good_item(['date' => '22/10/2026']),
        'title without en' => good_item(['title' => ['ar' => 'x']]),
        'title not object' => good_item(['title' => 'Hello']),
        'title empty list' => good_item(['title' => []]),
        'bad language code' => good_item(['title' => ['en' => 'x', 'English' => 'y']]),
        'empty body text' => good_item(['body' => ['en' => ' ']]),
        'body too long' => good_item(['body' => ['en' => str_repeat('x', 2001)]]),
        'javascript link' => good_item(['link' => 'javascript:alert(1)']),
        'bad end day' => good_item(['endDate' => 'soon']),
        'pinned not bool' => good_item(['pinned' => 'yes']),
        'unknown key' => good_item(['colour' => 'red']),
    ];
    foreach ($bad as $name => $item) {
        ok(fnx_announcements_validate(['items' => [$item]])['errors'] !== [], "must reject: $name");
    }
});

test('announcements: duplicate ids, a bad top level and unknown top keys are caught', function () {
    ok(fnx_announcements_validate(['items' => [good_item(), good_item()]])['errors'] !== []);
    ok(fnx_announcements_validate([])['errors'] !== []);
    ok(fnx_announcements_validate(['items' => 'x'])['errors'] !== []);
    ok(fnx_announcements_validate(['items' => [], 'extra' => 1])['errors'] !== []);
    ok(fnx_announcements_validate(['version' => 2, 'items' => []])['errors'] !== []);
    eq([], fnx_announcements_validate(['items' => []])['errors'], 'an empty list is fine');
});

test('announcements: the answer has version, items, one hour of cache and an ETag', function () {
    $r = fnx_announcements_answer(file_text([good_item()]), null);
    eq(200, $r->status);
    eq(['version', 'items'], array_keys(body($r)));
    eq('max-age=3600', $r->headers['Cache-Control']);
    ok(preg_match('~^"[0-9a-f]{32}"$~', $r->headers['ETag']) === 1);
});

test('announcements: the ETag changes with the content and a matching one gets 304', function () {
    $a = fnx_announcements_answer(file_text([good_item()]), null);
    $b = fnx_announcements_answer(file_text([good_item(['id' => 'a2'])]), null);
    ok($a->headers['ETag'] !== $b->headers['ETag']);
    $again = fnx_announcements_answer(file_text([good_item()]), $a->headers['ETag']);
    eq(304, $again->status);
    eq('', $again->body);
    eq(200, fnx_announcements_answer(file_text([good_item()]), $b->headers['ETag'])->status);
});

test('a missing announcements file is an empty list, not an error', function () {
    $r = fnx_announcements_answer(null, null);
    eq(200, $r->status);
    eq([], json_decode($r->body, true)['items']);
});

test('announcements: a broken file is a 5xx, never a half answer', function () {
    eq(500, fnx_announcements_answer('{not json', null)->status);
    eq(500, fnx_announcements_answer(file_text([good_item(['date' => 'x'])]), null)->status);
});

test('announcements: Arabic comes out as readable text, not escapes', function () {
    has('مرحبا', fnx_announcements_answer(file_text([good_item()]), null)->body);
});
