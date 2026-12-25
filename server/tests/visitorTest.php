<?php
declare(strict_types=1);

require_once __DIR__ . '/../lib/app.php';
require_once __DIR__ . '/../visitor/lib.php';

/** A stand-in for the database: a list of ranges. */
final class StubGeo implements GeoLookup
{
    public array $asked = [];

    public function __construct(private readonly array $answer)
    {
    }

    public function lookup(string $packedIp): array
    {
        $this->asked[] = $packedIp;
        return $this->answer;
    }
}

test('visitor: IPv4 answer with place, provider, headers and the credit', function () {
    $geo = new StubGeo(['country' => 'IQ', 'city' => 'Baghdad', 'provider' => 'Example Telecom']);
    $r = fnx_visitor_answer(make_request(headers: ['User-Agent' => 'Mozilla/5.0', 'Accept-Language' => 'ar,en;q=0.8']), $geo);
    $b = body($r);
    eq(200, $r->status);
    eq(1, $b['version']);
    eq('203.0.113.7', $b['ip']);
    eq(4, $b['ipVersion']);
    eq('IQ', $b['country']);
    eq('Baghdad', $b['city']);
    eq('Example Telecom', $b['provider']);
    eq([['name' => 'User-Agent', 'value' => 'Mozilla/5.0'], ['name' => 'Accept-Language', 'value' => 'ar,en;q=0.8']], $b['headers']);
    has('DB-IP', $b['credit']);
    has('CC-BY-4.0', $b['credit']);
    eq('no-store', $r->headers['Cache-Control']);
});

test('visitor: IPv6 answer, and IPv4-in-IPv6 is reported as IPv4', function () {
    $b = body(fnx_visitor_answer(make_request(server: ['REMOTE_ADDR' => '2001:db8::7']), new StubGeo([])));
    eq('2001:db8::7', $b['ip']);
    eq(6, $b['ipVersion']);
    eq(4, body(fnx_visitor_answer(make_request(server: ['REMOTE_ADDR' => '::ffff:198.51.100.2']), new StubGeo([])))['ipVersion']);
});

test('visitor: unknown place and provider are left out, not empty', function () {
    $b = body(fnx_visitor_answer(make_request(), new StubGeo([])));
    ok(!array_key_exists('country', $b) && !array_key_exists('city', $b) && !array_key_exists('provider', $b));
});

test('visitor: cookies and tokens are never echoed back', function () {
    $r = fnx_visitor_answer(make_request(headers: ['Cookie' => 'session=secret', 'Authorization' => 'Bearer x', 'User-Agent' => 'UA']), new StubGeo([]));
    ok(!str_contains($r->body, 'secret'));
    ok(!str_contains($r->body, 'Bearer'));
    eq(['User-Agent'], array_column(body($r)['headers'], 'name'));
});

test('visitor: a broken or missing database still answers with the address', function () {
    $broken = new class implements GeoLookup {
        public function lookup(string $packedIp): array
        {
            throw new RuntimeException('db down');
        }
    };
    eq('203.0.113.7', body(fnx_visitor_answer(make_request(), $broken))['ip']);
    eq('203.0.113.7', body(fnx_visitor_answer(make_request(), null))['ip']);
});

test('visitor: the database is asked with the 16-byte form, IPv4 mapped', function () {
    $geo = new StubGeo([]);
    fnx_visitor_answer(make_request(), $geo);
    eq(16, strlen($geo->asked[0]));
    eq("\xcb\x00\x71\x07", substr($geo->asked[0], 12));
    eq(str_repeat("\0", 10) . "\xff\xff", substr($geo->asked[0], 0, 12));
});

test('visitor: an unreadable address is a 400, not a guess', function () {
    eq(400, fnx_visitor_answer(make_request(server: ['REMOTE_ADDR' => 'junk']), new StubGeo([]))->status);
});
