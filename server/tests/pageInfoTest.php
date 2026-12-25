<?php
declare(strict_types=1);

require_once __DIR__ . '/../lib/app.php';
require_once __DIR__ . '/../page-info/lib.php';

function resolver(array $map = []): callable
{
    return static fn (string $host): array => $map[$host] ?? ['93.184.216.34'];
}

/** A fetch stub that answers from a list of pages by address. */
function pages(array $byUrl, array &$asked = []): callable
{
    return static function (array $guard, string $url) use ($byUrl, &$asked): ?array {
        $asked[] = $url . ' @ ' . $guard['ips'][0];
        return $byUrl[$url] ?? null;
    };
}

function html_page(string $body, string $type = 'text/html; charset=utf-8', int $status = 200, bool $tooBig = false): array
{
    return ['status' => $status, 'type' => $type, 'charset' => null, 'location' => '', 'body' => $body, 'tooBig' => $tooBig];
}

// The address guard

test('page-info guard: refuses addresses that are not public web addresses', function () {
    foreach ([
        'ftp://example.com/', 'file:///etc/passwd', 'javascript:alert(1)', 'http://localhost/', 'http://127.0.0.1/', 'http://127.1/',
        'http://[::1]/', 'http://10.0.0.5/', 'http://192.168.1.1/', 'http://172.16.0.1/', 'http://169.254.169.254/latest/meta-data',
        'http://100.64.0.1/', 'http://0.0.0.0/', 'http://2130706433/', 'http://0x7f.0.0.1/', 'http://[::ffff:127.0.0.1]/',
        'http://[fd00::1]/', 'http://[fe80::1]/', 'http://printer.local/', 'http://intranet/', 'http://user:pw@example.com/',
        'http://example.com:22/', 'http://example.com:8080/', 'not a url', '', 'http://', '//example.com/',
    ] as $url) {
        $r = fnx_guard_url($url, resolver());
        ok($r['ok'] === false, "must refuse $url");
    }
});

test('page-info guard: refuses a name that points at a private address, even among public ones', function () {
    ok(fnx_guard_url('http://sneaky.example.com/', resolver(['sneaky.example.com' => ['127.0.0.1']]))['ok'] === false);
    ok(fnx_guard_url('http://sneaky.example.com/', resolver(['sneaky.example.com' => ['93.184.216.34', '10.0.0.1']]))['ok'] === false);
    ok(fnx_guard_url('http://sneaky.example.com/', resolver(['sneaky.example.com' => ['::1']]))['ok'] === false);
    eq('unreachable', fnx_guard_url('http://nowhere.example.com/', resolver(['nowhere.example.com' => []]))['reason']);
});

test('page-info guard: accepts public http and https addresses and returns the checked addresses', function () {
    $r = fnx_guard_url('https://example.com/a?b=1', resolver());
    ok($r['ok']);
    eq(443, $r['port']);
    eq(['93.184.216.34'], $r['ips']);
    ok(fnx_guard_url('http://example.com:80/', resolver())['ok']);
    ok(fnx_guard_url('https://8.8.8.8/', resolver())['ok']);
    ok(fnx_guard_url('https://[2606:4700:4700::1111]/', resolver())['ok']);
});

test('page-info guard: a host with a dot at the end is refused', function () {
    foreach (['http://attacker.example.com./x', 'https://example.com.', 'http://8.8.8.8./', 'https://example.com.:443/'] as $url) {
        eq('host', fnx_guard_url($url, resolver())['reason'] ?? null, $url);
    }
});

test('page-info guard: the address to fetch is built from the checked parts', function () {
    eq('https://example.com/a?b=1', fnx_guard_url('HTTPS://Example.COM/a?b=1#frag', resolver())['url']);
    eq('http://example.com:80/', fnx_guard_url('http://example.com:80', resolver())['url']);
    eq('http://example.com/?q=1', fnx_guard_url('http://example.com?q=1', resolver())['url']);
    eq('https://[2606:4700:4700::1111]/x', fnx_guard_url('https://[2606:4700:4700::1111]/x', resolver())['url']);
});

test('page-info: a redirect to a host with a dot at the end is not fetched', function () {
    $asked = [];
    $redirect = ['status' => 302, 'type' => '', 'charset' => null, 'location' => 'http://rebind.example.com./x', 'body' => '', 'tooBig' => false];
    $r = fnx_page_info('https://example.com/go', resolver(), pages(['https://example.com/go' => $redirect], $asked));
    eq(404, $r->status);
    eq(1, count($asked));
});

test('page-info: the first request with a dot at the end is a 400', function () {
    eq(400, fnx_page_info('http://attacker.example.com./x', resolver(), pages([]))->status);
});

// Parsing

test('page-info parse: title, with entities and spaces cleaned', function () {
    $r = fnx_parse_head("<html><head>\n<title>\n  Tom &amp; Jerry \n  Fan Page </title></head><body>", 'https://example.com/');
    eq('Tom & Jerry Fan Page', $r['title']);
});

test('page-info parse: Arabic title and a non-UTF-8 page', function () {
    eq('أدوات', fnx_parse_head('<head><title>أدوات</title></head>', 'https://example.com/')['title']);
    $latin = '<head><meta charset="iso-8859-1"><title>Caf' . "\xe9" . '</title></head>';
    eq('Café', fnx_parse_head($latin, 'https://example.com/')['title']);
});

test('page-info parse: og:title is the fallback, no title gives nothing', function () {
    eq('Shared', fnx_parse_head('<head><meta property="og:title" content="Shared"></head>', 'https://example.com/')['title']);
    eq([], fnx_parse_head('<head></head>', 'https://example.com/'));
});

test('page-info parse: the icon is made absolute and unsafe ones are dropped', function () {
    $page = 'https://example.com/docs/page.html';
    eq('https://example.com/favicon.png', fnx_parse_head('<head><link rel="icon" href="/favicon.png"></head>', $page)['icon']);
    eq('https://example.com/docs/i.ico', fnx_parse_head('<head><link rel="shortcut icon" href="i.ico"></head>', $page)['icon']);
    eq('https://cdn.example.net/i.png', fnx_parse_head('<head><link rel="icon" href="//cdn.example.net/i.png"></head>', $page)['icon']);
    eq('https://example.com/touch.png', fnx_parse_head('<head><link rel="apple-touch-icon" href="/touch.png"></head>', $page)['icon']);
    eq('https://example.com/a.png', fnx_parse_head('<head><link rel="apple-touch-icon" href="/touch.png"><link rel="icon" href="/a.png"></head>', $page)['icon'], 'plain icon wins');
    ok(!isset(fnx_parse_head('<head><link rel="icon" href="javascript:alert(1)"></head>', $page)['icon']));
    ok(!isset(fnx_parse_head('<head><link rel="icon" href="data:image/png;base64,AAAA"></head>', $page)['icon']));
    ok(!isset(fnx_parse_head('<head><link rel="stylesheet" href="/x.css"></head>', $page)['icon']));
});

test('page-info parse: nothing after </head> is read', function () {
    $r = fnx_parse_head('<head></head><body><title>Wrong</title><link rel="icon" href="/wrong.png">', 'https://example.com/');
    eq([], $r);
});

test('page-info parse: a home page takes the site name from og:site_name or application-name, a deeper page keeps its title', function () {
    $head = '<head><title>GitHub · Change is constant. GitHub keeps you ahead. · GitHub</title><meta property="og:site_name" content="GitHub" /></head>';
    eq('GitHub', fnx_parse_head($head, 'https://github.com/', null, true)['title']);
    eq('GitHub · Change is constant. GitHub keeps you ahead. · GitHub', fnx_parse_head($head, 'https://github.com/', null, false)['title']);
    eq('Acme', fnx_parse_head('<head><title>Acme - Home</title><meta name="application-name" content="Acme"></head>', 'https://acme.test/', null, true)['title']);
    eq('Site One', fnx_parse_head('<head><meta name="application-name" content="App"><meta property="og:site_name" content="Site One"><title>X</title></head>', 'https://a.test/', null, true)['title'], 'og:site_name wins');
    eq('Only Name', fnx_parse_head('<head><meta property="og:site_name" content="Only Name"></head>', 'https://a.test/', null, true)['title'], 'no title at all');
});

test('page-info parse: meta tags in either attribute order, either quote, or none', function () {
    foreach ([
        '<meta content="Acme" property="og:site_name">',
        "<meta content='Acme' property='og:site_name'>",
        '<meta property=og:site_name content=Acme>',
        '<META NAME="OG:SITE_NAME" CONTENT="Acme" />',
        '<meta property="og:site_name" content="A &amp; B > C" data-x="1">',
    ] as $i => $tag) {
        $r = fnx_parse_head('<head><title>Other - Home</title>' . $tag . '</head>', 'https://a.test/', null, true);
        eq($i === 4 ? 'A & B > C' : 'Acme', $r['title'], $tag);
    }
    eq('Shared', fnx_parse_head('<head><meta content="Shared" property="og:title"></head>', 'https://a.test/')['title']);
});

test('page-info parse: a home page without a site name uses the title before its first separator', function () {
    foreach ([
        ['BBC News - Breaking news, video and the latest top stories', 'BBC News'],
        ['Example | Welcome', 'Example'],
        ['Example · Welcome', 'Example'],
        ['Example — Welcome', 'Example'],
        ['Example: Welcome', 'Example'],
        ['A: B - C', 'A: B - C'],
        ['One | Two - Three', 'One'],
        ['Two - Three | One', 'Two'],
        ['X - Long page title', 'X - Long page title'],
        ['No separators here', 'No separators here'],
        ['Well-known site', 'Well-known site'],
        ['Example – Welcome', 'Example'],
        ['Home - Acme Shop', 'Acme Shop'],
        ['Homepage | Acme Shop | Deals', 'Acme Shop'],
        ['Home Page – Acme', 'Acme'],
        ['Welcome · Acme', 'Acme'],
        ['Official Site: Acme', 'Acme'],
        ['الرئيسية - متجر النور', 'متجر النور'],
        ['الصفحة الرئيسية | متجر النور', 'متجر النور'],
        ['مرحبا — متجر النور', 'متجر النور'],
        ['Home', 'Home'],
        ['Home - Welcome', 'Home - Welcome'],
    ] as [$title, $want]) {
        eq($want, fnx_parse_head('<head><title>' . $title . '</title></head>', 'https://a.test/', null, true)['title'], $title);
    }
});

test('page-info parse: only the document title is read, not a later title element', function () {
    $r = fnx_parse_head('<head><title>Real</title><svg><title>Icon</title></svg></head>', 'https://a.test/', null, false);
    eq('Real', $r['title']);
});

test('page-info: only an address with no path and no query is a home page', function () {
    foreach (['https://a.test', 'https://a.test/'] as $url) {
        ok(fnx_is_home($url), $url);
    }
    foreach (['https://a.test/news', 'https://a.test/?q=1', 'https://a.test/index.html'] as $url) {
        ok(!fnx_is_home($url), $url);
    }
});

test('page-info: the asked address decides, so a redirect from the root to a deeper page still names the site', function () {
    $redirect = ['status' => 301, 'type' => '', 'charset' => null, 'location' => '/en/', 'body' => '', 'tooBig' => false];
    $page = html_page('<head><title>Shop - English</title><meta property="og:site_name" content="The Shop"></head>');
    $r = fnx_page_info('https://shop.test/', resolver(), pages(['https://shop.test/' => $redirect, 'https://shop.test/en/' => $page]));
    eq('The Shop', body($r)['title']);
    $r = fnx_page_info('https://shop.test/en/', resolver(), pages(['https://shop.test/en/' => $page]));
    eq('Shop - English', body($r)['title']);
});

// The whole job

test('page-info: a good page answers { version, url, title, icon } and is cached 24 hours', function () {
    $r = fnx_page_info('https://example.com/', resolver(), pages([
        'https://example.com/' => html_page('<head><title>Example</title><link rel="icon" href="/f.ico"></head>'),
    ]));
    eq(200, $r->status);
    eq(['version' => 1, 'url' => 'https://example.com/', 'title' => 'Example', 'icon' => 'https://example.com/f.ico'], body($r));
    eq('max-age=86400', $r->headers['Cache-Control']);
});

test('page-info: a private address is 400 and is never fetched', function () {
    $asked = [];
    $r = fnx_page_info('http://192.168.0.1/', resolver(), pages([], $asked));
    eq(400, $r->status);
    eq([], $asked);
});

test('page-info: an unreachable page is 404, a page that is too big is 413', function () {
    eq(404, fnx_page_info('https://example.com/', resolver(), pages([]))->status);
    eq(404, fnx_page_info('https://example.com/', resolver(), pages(['https://example.com/' => html_page('', status: 500)]))->status);
    eq(413, fnx_page_info('https://example.com/', resolver(), pages(['https://example.com/' => html_page('x', tooBig: true)]))->status);
});

test('page-info: a page that is not HTML answers with the address only', function () {
    $r = fnx_page_info('https://example.com/a.pdf', resolver(), pages(['https://example.com/a.pdf' => html_page('%PDF', 'application/pdf')]));
    eq(['version' => 1, 'url' => 'https://example.com/a.pdf'], body($r));
});

test('page-info: a redirect is followed, and a redirect to a private address is not', function () {
    $asked = [];
    $redirect = ['status' => 301, 'type' => '', 'charset' => null, 'location' => '/new', 'body' => '', 'tooBig' => false];
    $r = fnx_page_info('https://example.com/old', resolver(), pages([
        'https://example.com/old' => $redirect,
        'https://example.com/new' => html_page('<head><title>New</title></head>'),
    ], $asked));
    eq('New', body($r)['title']);

    $asked = [];
    $evil = ['status' => 302, 'type' => '', 'charset' => null, 'location' => 'http://169.254.169.254/latest', 'body' => '', 'tooBig' => false];
    $r = fnx_page_info('https://example.com/go', resolver(), pages(['https://example.com/go' => $evil], $asked));
    eq(404, $r->status);
    eq(1, count($asked), 'the private hop was not fetched');
});

test('page-info: a redirect loop ends in 404', function () {
    $loop = ['status' => 302, 'type' => '', 'charset' => null, 'location' => '/a', 'body' => '', 'tooBig' => false];
    eq(404, fnx_page_info('https://example.com/a', resolver(), pages(['https://example.com/a' => $loop]))->status);
});

test('page-info: the fetch is pinned to the address that was checked', function () {
    $asked = [];
    fnx_page_info('https://example.com/', resolver(['example.com' => ['93.184.216.34']]), pages(['https://example.com/' => html_page('<head></head>')], $asked));
    eq(['https://example.com/ @ 93.184.216.34'], $asked);
});

test('page-info: addresses that carry or lead to a private address are not public', function () {
    foreach (['10.0.0.1', '127.0.0.1', '2002:c000:204::1', '2002::', '2001:0:4136:e378:8000:63bf:3fff:fdd2', '2001::1', '64:ff9b::808:808', '64:ff9b:1::1', '64:ff9b:1:ffff::1', 'fe80::1', 'fd00::1', 'ff02::1', '::1',
        '::', '::2', '::ffff:8.8.8.8', '::ffff:0:1', '100::1', '100::ffff:0:0:1', '2001:db8::1', '2001:db8:ffff::1', '2001:10::1', '2001:1f::1', 'fec0::1', 'feff::1',
        '192.0.2.1', '198.51.100.7', '203.0.113.255', '::ffff:0:0:1', '::ffff:0:808:808', '192.0.0.1', '192.0.0.255', '224.0.0.1', '239.255.255.255', '255.255.255.255', '240.0.0.1', '100.127.255.255', '198.19.255.255', '0.1.2.3', '192.168.0.1', '169.254.1.1', '172.31.255.255'] as $ip) {
        ok(!fnx_ip_is_public($ip), "$ip");
    }
    foreach (['93.184.216.34', '2606:2800:220:1:248:1893:25c8:1946', '2001:1::1', '2001:20::1', '2001:db9::1', '100:0:0:1::1', '2003::1', '64:ff9b:2::1', '192.0.1.1', '223.255.255.255', '100.128.0.1', '198.20.0.1', '172.32.0.1'] as $ip) {
        ok(fnx_ip_is_public($ip), "$ip");
    }
});
