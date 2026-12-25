<?php
declare(strict_types=1);

require_once __DIR__ . '/../lib/app.php';
require_once __DIR__ . '/../prices/lib.php';

/** A channel page with the given posts, all posted at `$at`, in the markup t.me/s/<channel> uses. */
function channel_html(array $posts, string $at = '2026-10-22T07:00:00+00:00'): string
{
    $html = '<html><body><div class="tgme_channel_history">';
    foreach ($posts as $text) {
        $html .= '<div class="tgme_widget_message_wrap"><div class="tgme_widget_message_text js-message_text" dir="auto">'
            . str_replace("\n", '<br/>', $text) . '</div><time datetime="' . $at . '" class="time"></time></div>';
    }
    return $html . '</div></body></html>';
}

function prices_config(array $channels = ['chan_alpha', 'chan_beta', 'chan_gamma']): Config
{
    return new Config(['prices' => ['telegram_channels' => $channels, 'stablecoins' => ['tether', 'usd-coin']]]);
}

const GOOD_POSTS = ["صباح الخير\nسعر الدولار 100$ = 148,500 دينار\nعيار 21: 495,000\nعيار 18: 424,000"];

function coins_json(): string
{
    return json_encode([
        ['id' => 'bitcoin', 'symbol' => 'btc', 'name' => 'Bitcoin', 'current_price' => 98000, 'price_change_percentage_24h' => 1.234],
        ['id' => 'tether', 'symbol' => 'usdt', 'name' => 'Tether', 'current_price' => 1.0, 'price_change_percentage_24h' => 0.0],
        ['id' => 'ethereum', 'symbol' => 'eth', 'name' => 'Ethereum', 'current_price' => 3900, 'price_change_percentage_24h' => -0.8],
        ['id' => 'usd-coin', 'symbol' => 'usdc', 'name' => 'USDC', 'current_price' => 1.0, 'price_change_percentage_24h' => 0.0],
        ['id' => 'binancecoin', 'symbol' => 'bnb', 'name' => 'BNB', 'current_price' => 640, 'price_change_percentage_24h' => 0.1],
        ['id' => 'solana', 'symbol' => 'sol', 'name' => 'Solana', 'current_price' => 150, 'price_change_percentage_24h' => 2],
    ]);
}

/** A fetcher over canned pages; an address not listed is a failed read. */
function canned(array $pages): callable
{
    return static function (string $url) use ($pages): ?string {
        foreach ($pages as $needle => $body) {
            if (str_contains($url, (string) $needle)) {
                return $body;
            }
        }
        return null;
    };
}

test('prices: reads the dollar and both golds from a good post', function () {
    $posts = fnx_telegram_posts(channel_html(GOOD_POSTS));
    eq(148500, fnx_extract_dollar($posts, [100000, 250000]));
    eq(495000, fnx_extract_gold($posts, 21, [100000, 5000000]));
    eq(424000, fnx_extract_gold($posts, 18, [100000, 5000000]));
});

test('prices: Arabic-Indic digits and separators are read', function () {
    $posts = fnx_telegram_posts(channel_html(['١٠٠ دولار = ١٤٨٬٥٠٠', 'عيار ٢١ = ٤٩٥.٠٠٠']));
    eq(148500, fnx_extract_dollar($posts, [100000, 250000]));
    eq(495000, fnx_extract_gold($posts, 21, [100000, 5000000]));
});

test('prices: a mithqal line with another karat is never read as karat 21 or 18', function () {
    foreach (['سعر مثقال عيار 24: 1,020,000', 'سعر مثقال عيار ٢٤: 1,020,000', 'المثقال عيار 22: 930,000', 'المثقال 14: 600,000', 'مثقال عيار 12 = 500,000', 'مثقال 9: 380,000', 'مثقال عيار ٩: 380,000', 'سعر المثقال عيار 10: 420,000'] as $line) {
        $posts = fnx_telegram_posts(channel_html([$line]));
        eq(null, fnx_extract_gold($posts, 21, [100000, 5000000]), $line);
        eq(null, fnx_extract_gold($posts, 18, [100000, 5000000]), $line);
    }
    $posts = fnx_telegram_posts(channel_html(['سعر بيع المثقال الآن: 885,000 دينار عراقي']));
    eq(885000, fnx_extract_gold($posts, 21, [100000, 5000000]), 'no karat named: still 21');
});

test('prices: the newest post wins', function () {
    $posts = fnx_telegram_posts(channel_html(['الدولار 100$ = 147,000', 'الدولار 100$ = 148,000']));
    eq(148000, fnx_extract_dollar($posts, [100000, 250000]));
});

test('prices: a garbled post gives nothing, and numbers outside the bounds are ignored', function () {
    $posts = fnx_telegram_posts(channel_html(['hello world', "الدولار غالي اليوم\nرقم 12", 'USD 100 = 9999999']));
    eq(null, fnx_extract_dollar($posts, [100000, 250000]));
    eq(null, fnx_extract_gold($posts, 21, [100000, 5000000]));
    eq([], fnx_telegram_posts('<html>not a channel</html>'));
});

test('prices: an outlier channel is dropped and the middle of the rest wins', function () {
    $r = fnx_combine(['a' => 148500, 'b' => 148600, 'c' => 190000], 3.0, 1, null);
    eq(148550, $r['value']);
    eq(['a', 'b'], $r['channels']);
});

test('prices: three channels, the middle one is kept when all agree', function () {
    $r = fnx_combine(['a' => 148000, 'b' => 148500, 'c' => 149000], 3.0, 1, null);
    eq(148500, $r['value']);
    eq(3, count($r['channels']));
});

test('prices: two channels that disagree follow the last good price, or publish nothing', function () {
    eq(null, fnx_combine(['a' => 148000, 'b' => 170000], 3.0, 1, null));
    $r = fnx_combine(['a' => 148000, 'b' => 170000], 3.0, 1, 149000);
    eq(148000, $r['value']);
    eq(['a'], $r['channels']);
});

test('prices: min_sources can demand agreement', function () {
    eq(null, fnx_combine(['a' => 148000], 3.0, 2, null));
});

test('prices: a run with one channel down still publishes from the others', function () {
    $fetch = canned([
        'chan_alpha' => channel_html(GOOD_POSTS),
        'chan_beta' => channel_html(["الدولار 100$ = 148,700\nعيار 21 = 496,000\nعيار 18 = 425,000"]),
        'coins/markets' => coins_json(),
        'market_chart' => json_encode(['prices' => [[1_700_000_000_000, 90000], [1_700_086_400_000, 91000]]]),
    ]);
    $now = Date::parse('2026-10-22T08:00:00Z');
    $state = fnx_prices_run(prices_config(), fnx_prices_empty_state(), $fetch, $now);
    eq(148600, $state['dollar']['v']);
    eq(['@chan_alpha', '@chan_beta'], array_column($state['dollar']['sources'], 'name'));
    eq('https://t.me/chan_alpha', $state['dollar']['sources'][0]['url']);
    eq(495500, $state['k21']['v']);
    eq(424500, $state['k18']['v']);
});

test('prices: coins are the top three, no stablecoins, symbols upper-case', function () {
    $coins = fnx_parse_coins(coins_json(), ['tether', 'usd-coin'], 3);
    eq(['bitcoin', 'ethereum', 'binancecoin'], array_column($coins, 'id'));
    eq('BTC', $coins[0]['symbol']);
    eq(1.23, $coins[0]['change24h']);
    eq([], fnx_parse_coins('garbage', [], 3));
});

test('prices: every channel failing keeps the last good price and its time', function () {
    $now = Date::parse('2026-10-22T08:00:00Z');
    $fetch = canned(['chan_alpha' => channel_html(GOOD_POSTS), 'coins/markets' => coins_json(), 'market_chart' => '{"prices":[]}']);
    $good = fnx_prices_run(prices_config(['chan_alpha']), fnx_prices_empty_state(), $fetch, $now);
    $later = fnx_prices_run(prices_config(['chan_alpha']), $good, canned([]), $now + 3_600_000);
    unset($good['read'], $later['read']);
    eq($good, $later);
});

test('prices: the answer has the contract shape', function () {
    $now = Date::parse('2026-10-22T08:00:00Z');
    $fetch = canned(['chan_alpha' => channel_html(GOOD_POSTS), 'coins/markets' => coins_json(), 'market_chart' => json_encode(['prices' => [[$now - 86_400_000, 97000]]])]);
    $state = fnx_prices_run(prices_config(['chan_alpha']), fnx_prices_empty_state(), $fetch, $now);
    $answer = body(Response::json(fnx_prices_answer($state)));
    eq(1, $answer['version']);
    eq('2026-10-22T08:00:00Z', $answer['updatedAt']);
    eq(['iqdPer100', 'change24h', 'sources', 'postedAt'], array_keys($answer['dollar']));
    eq(['k21', 'k18', 'change24h', 'sources', 'postedAt'], array_keys($answer['gold']));
    eq(3, count($answer['coins']));
    eq(['id', 'symbol', 'name', 'usd', 'change24h'], array_keys($answer['coins'][0]));
    eq(['dollar', 'coins'], array_keys($answer['history']));
    eq(['bitcoin', 'ethereum', 'binancecoin'], array_keys($answer['history']['coins']));
    eq(['t', 'v'], array_keys($answer['history']['dollar'][0]));
    eq(['name' => 'CoinGecko', 'url' => 'https://www.coingecko.com'], $answer['coinSource']);
});

test('prices: no answer until some price was read; empty coins stay an object', function () {
    eq(null, fnx_prices_answer(fnx_prices_empty_state()));
    $state = fnx_prices_empty_state();
    $state['dollar'] = ['v' => 148500, 'sources' => []];
    $state['k21'] = ['v' => 495000, 'sources' => []];
    $state['k18'] = ['v' => 424000, 'sources' => []];
    $state['updatedAtMs'] = 1_700_000_000_000;
    has('"coins":{}', Response::json(fnx_prices_answer($state))->body);
});

test('prices: history is thinned to a step and cut to 30 days; change24h compares with a day ago', function () {
    $day = 86_400_000;
    $now = 100 * $day;
    $points = [['t' => $now - 40 * $day, 'v' => 1], ['t' => $now - $day, 'v' => 100]];
    $points = fnx_history_add($points, $now, 110);
    eq(2, count($points), 'old point dropped, new added');
    eq(2, count(fnx_history_add($points, $now + 1000, 111)), 'too soon: no new point');
    eq(10.0, fnx_change24h($points, $now, 110));
    eq(0.0, fnx_change24h([], $now, 110));
});

test('prices: invalid channel names are never fetched', function () {
    $asked = [];
    $fetch = static function (string $url) use (&$asked): ?string {
        $asked[] = $url;
        return null;
    };
    fnx_prices_run(prices_config(['../etc', 'ok_channel', 'a b']), fnx_prices_empty_state(), $fetch, 1);
    eq(true, in_array('https://t.me/s/ok_channel', $asked, true));
    eq(false, in_array('https://t.me/s/../etc', $asked, true));
    eq(2, count($asked), 'one channel and CoinGecko');
});

test('prices: no channels configured still runs (empty list is the default)', function () {
    $state = fnx_prices_run(prices_config([]), fnx_prices_empty_state(), canned([]), 1);
    eq(null, fnx_prices_answer($state));
});

test('prices: 503 while nothing is published, then the stored body byte for byte', function () {
    $store = new ArrayPricesStore();
    $get = make_request('GET', '/prices');
    $none = fnx_prices_handle($get, $store);
    eq(503, $none->status);
    eq(Response::error(503, 'no_data')->body, $none->body);
    $store->publish('', 1);
    eq(503, fnx_prices_handle($get, $store)->status, 'an empty body is no answer');
    $store->publish('{"version":1}', 2);
    $served = fnx_prices_handle($get, $store);
    eq(200, $served->status);
    eq('{"version":1}', $served->body);
    eq('max-age=900', $served->headers['Cache-Control']);
    eq(404, fnx_prices_handle(make_request('POST', '/prices'), $store)->status);
});

test('prices: the cron run saves the state and publishes the same body the answer encodes to', function () {
    $now = Date::parse('2026-10-22T08:00:00Z');
    $fetch = canned(['chan_alpha' => channel_html(GOOD_POSTS), 'coins/markets' => coins_json(), 'market_chart' => '{"prices":[]}']);
    $store = new ArrayPricesStore();
    fnx_prices_cron(prices_config(['chan_alpha']), $store, $fetch, $now);
    eq(148500, $store->state['dollar']['v']);
    eq(Response::json(fnx_prices_answer($store->state))->body, $store->published());
    eq($now, $store->madeAtMs);
});

test('prices: a run that reads nothing publishes nothing and keeps what was published', function () {
    $store = new ArrayPricesStore();
    fnx_prices_cron(prices_config([]), $store, canned([]), 1);
    eq(null, $store->published());
    $store->publish('old', 5);
    fnx_prices_cron(prices_config([]), $store, canned([]), 2);
    eq('old', $store->published());
});

test('prices: a coin that leaves the top list loses its history', function () {
    $now = Date::parse('2026-10-22T08:00:00Z');
    $chart = json_encode(['prices' => [[$now - 86_400_000, 1]]]);
    $store = new ArrayPricesStore();
    fnx_prices_cron(prices_config(['chan_alpha']), $store, canned(['coins/markets' => coins_json(), 'market_chart' => $chart]), $now);
    eq(['bitcoin', 'ethereum', 'binancecoin'], array_keys($store->state['history']['coins']));
    $fewer = json_encode([['id' => 'bitcoin', 'symbol' => 'btc', 'name' => 'Bitcoin', 'current_price' => 99000]]);
    fnx_prices_cron(prices_config(['chan_alpha']), $store, canned(['coins/markets' => $fewer]), $now + 3_600_000);
    eq(['bitcoin'], array_keys($store->state['history']['coins']));
});

test('prices: history keeps one point per 3 hours and nothing older than 30 days', function () {
    $day = 86_400_000;
    $now = 100 * $day;
    $points = fnx_history_add([], $now - 31 * $day, 1);
    $points = fnx_history_add($points, $now - 3 * 3_600_000, 2);
    eq([['t' => $now - 3 * 3_600_000, 'v' => 2]], $points, 'the 31-day-old point is cut');
    eq(1, count(fnx_history_add($points, $now - 3_600_000, 3)), 'two hours later: no point');
    eq(2, count(fnx_history_add($points, $now, 3)), 'three hours later: a point');
    eq(2, count(fnx_history_add([['t' => $now - 30 * $day, 'v' => 1]], $now, 2)), 'exactly 30 days old is kept');
});

test('prices: stored numbers keep their JSON form', function () {
    eq(148500, fnx_prices_number('148500'));
    eq(98000, fnx_prices_number(98000.0));
    eq(0.5, fnx_prices_number('0.5'));
});

/** The real t.me/s/iqborsa page as fetched on 2026-12-21: 20 posts, 13 of them the Baghdad dollar, the rest news and verses. */
function iqborsa_html(): string
{
    return (string) file_get_contents(__DIR__ . '/fixtures/iqborsa.html');
}

test('prices iqborsa: every post on the real page is read, oldest first', function () {
    // The channel puts a no-break space after الدولار.
    $posts = fnx_telegram_posts(iqborsa_html());
    eq(20, count($posts));
    eq("سعر الدولار\u{00A0} - بغداد\n\n167.950", $posts[0]);
    eq("سعر الدولار\u{00A0} - بغداد\n\n168.450", $posts[18]);
});

test('prices iqborsa: the dollar is the newest Baghdad post, 168.450 read as 168450; the channel has no gold', function () {
    $posts = fnx_telegram_posts(iqborsa_html());
    eq(168450, fnx_extract_dollar($posts, [100000, 250000]));
    eq(null, fnx_extract_gold($posts, 21, [100000, 5000000]));
    eq(null, fnx_extract_gold($posts, 18, [100000, 5000000]));
});

test('prices iqborsa: a number outside the bounds is ignored', function () {
    eq(null, fnx_extract_dollar(fnx_telegram_posts(iqborsa_html()), [170000, 250000]));
});

test('prices iqborsa: posts older than the age limit are not read', function () {
    $html = iqborsa_html();
    eq(168450, fnx_extract_dollar(fnx_telegram_posts($html, Date::parse('2026-12-20T00:00:00Z')), [100000, 250000]));
    eq(3, count(fnx_telegram_posts($html, Date::parse('2026-12-20T15:00:00Z'))));
    eq([], fnx_telegram_posts($html, Date::parse('2026-12-21T00:00:00Z')));
    $fetch = canned(['iqborsa' => $html]);
    $fresh = fnx_prices_run(prices_config(['iqborsa']), fnx_prices_empty_state(), $fetch, Date::parse('2026-12-20T20:00:00Z'));
    eq(168450, $fresh['dollar']['v']);
    $stale = fnx_prices_run(prices_config(['iqborsa']), fnx_prices_empty_state(), $fetch, Date::parse('2026-12-23T00:00:00Z'));
    eq(null, $stale['dollar']);
    eq(false, $stale['read']['dollar']);
});

test('prices iqborsa: the cron run publishes the dollar alone, with no gold, and says nothing about gold never read', function () {
    $store = new ArrayPricesStore();
    $now = Date::parse('2026-12-20T20:00:00Z');
    fnx_prices_cron(prices_config(['iqborsa']), $store, canned(['iqborsa' => iqborsa_html()]), $now);
    eq(168450, $store->state['dollar']['v']);
    eq([['name' => '@iqborsa', 'url' => 'https://t.me/iqborsa']], $store->state['dollar']['sources']);
    eq(true, $store->runs[0]['ok']);
    eq(null, $store->runs[0]['error']);
    $answer = body(Response::raw((string) $store->published()));
    eq(168450, $answer['dollar']['iqdPer100']);
    eq(false, array_key_exists('gold', $answer));
    eq(200, fnx_prices_handle(make_request('GET', '/prices'), $store)->status);
});

test('prices: gold only is published with gold and no dollar; one karat leaves the other key out', function () {
    $now = Date::parse('2026-10-22T08:00:00Z');
    $store = new ArrayPricesStore();
    fnx_prices_cron(prices_config(['chan_alpha']), $store, canned(['chan_alpha' => channel_html(["عيار 21: 495,000\nعيار 18: 424,000"])]), $now);
    $answer = body(Response::raw((string) $store->published()));
    eq(false, array_key_exists('dollar', $answer));
    eq(495000, $answer['gold']['k21']);
    eq(424000, $answer['gold']['k18']);
    eq([], $answer['history']['dollar']);
    $state = fnx_prices_empty_state();
    $state['k18'] = ['v' => 424000, 'sources' => [['name' => '@a', 'url' => 'https://t.me/a']]];
    $gold = fnx_prices_answer($state)['gold'];
    eq(['k18', 'sources'], array_keys($gold));
});

test('prices: nothing ever read publishes nothing and the endpoint answers 503', function () {
    $store = new ArrayPricesStore();
    fnx_prices_cron(prices_config(['chan_alpha']), $store, canned(['chan_alpha' => channel_html(['hello world'])]), 1);
    eq(null, $store->published());
    eq(false, $store->runs[0]['ok']);
    eq('no dollar price read from: @chan_alpha; no gold 21 price read from: @chan_alpha; no gold 18 price read from: @chan_alpha', $store->runs[0]['error']);
    eq(503, fnx_prices_handle(make_request('GET', '/prices'), $store)->status);
});

test('prices iqborsa: a later run that adds gold publishes both; a later run that loses the gold notes it', function () {
    $store = new ArrayPricesStore();
    $now = Date::parse('2026-12-20T20:00:00Z');
    $iqborsa = canned(['iqborsa' => iqborsa_html()]);
    fnx_prices_cron(prices_config(['iqborsa']), $store, $iqborsa, $now);
    $gold = channel_html(["عيار 21: 495,000\nعيار 18: 424,000"], '2026-12-20T19:00:00+00:00');
    fnx_prices_cron(prices_config(['iqborsa', 'chan_gold']), $store, canned(['iqborsa' => iqborsa_html(), 'chan_gold' => $gold]), $now + 3_600_000);
    $answer = body(Response::raw((string) $store->published()));
    eq(168450, $answer['dollar']['iqdPer100']);
    eq(495000, $answer['gold']['k21']);
    eq(true, $store->runs[1]['ok']);
    eq(null, $store->runs[1]['error']);
    fnx_prices_cron(prices_config(['iqborsa', 'chan_gold']), $store, $iqborsa, $now + 7_200_000);
    eq(true, $store->runs[2]['ok']);
    eq('no gold 21 price read from: @iqborsa, @chan_gold; no gold 18 price read from: @iqborsa, @chan_gold', $store->runs[2]['error']);
    eq(495000, body(Response::raw((string) $store->published()))['gold']['k21']);
});

test('prices: a run that reads no dollar and no gold is recorded failed and the last good price stays', function () {
    $store = new ArrayPricesStore();
    $now = Date::parse('2026-10-22T08:00:00Z');
    fnx_prices_cron(prices_config(['chan_alpha']), $store, canned(['chan_alpha' => channel_html(GOOD_POSTS)]), $now);
    $body = $store->published();
    fnx_prices_cron(prices_config(['chan_alpha']), $store, canned(['chan_alpha' => channel_html(['hello world'])]), $now + 3_600_000);
    eq(false, $store->runs[1]['ok']);
    eq(148500, $store->state['dollar']['v']);
    eq(495000, $store->state['k21']['v']);
    eq($now, $store->state['updatedAtMs']);
    eq($body, $store->published());
});

/** The real t.me/s/iraqgoldprice page as fetched on 2026-12-21: newest gold post 17 Dec (885,000), then its approximate dollar line. */
function iraqgold_html(): string
{
    return (string) file_get_contents(__DIR__ . '/fixtures/iraqgoldprice.html');
}

function both_channels_config(): Config
{
    return new Config(['prices' => ['telegram_channels' => ['iqborsa' => ['dollar'], 'iraqgoldprice' => ['gold']]]]);
}

test('prices iraqgoldprice: the newest mithqal post is gold 21 at 885000; there is no karat 18', function () {
    $posts = fnx_telegram_posts(iraqgold_html());
    eq(885000, fnx_extract_gold($posts, 21, [100000, 5000000]));
    eq(null, fnx_extract_gold($posts, 18, [100000, 5000000]));
});

test('prices iraqgoldprice: a mithqal post with an arrow line before it is read', function () {
    $post = array_values(array_filter(fnx_telegram_posts(iraqgold_html()), static fn (string $p): bool => str_contains($p, '870,000')));
    eq(1, count($post));
    eq(true, str_starts_with($post[0], 'انخفاض'));
    eq(870000, fnx_extract_gold($post, 21, [100000, 5000000]));
});

test('prices iraqgoldprice: read for gold only, its dollar line is not used', function () {
    $config = new Config(['prices' => ['telegram_channels' => ['iraqgoldprice' => ['gold']]]]);
    $state = fnx_prices_run($config, fnx_prices_empty_state(), canned(['iraqgoldprice' => iraqgold_html()]), Date::parse('2026-12-20T20:00:00Z'));
    eq(null, $state['dollar']);
    eq(885000, $state['k21']['v']);
    eq(Date::parse('2026-12-17T13:11:53Z'), $state['k21']['atMs']);
});

test('prices iraqgoldprice: a gold post older than 10 days is skipped', function () {
    $fetch = canned(['iraqgoldprice' => iraqgold_html()]);
    $inside = fnx_prices_run(both_channels_config(), fnx_prices_empty_state(), $fetch, Date::parse('2026-12-27T13:00:00Z'));
    eq(885000, $inside['k21']['v']);
    $outside = fnx_prices_run(both_channels_config(), fnx_prices_empty_state(), $fetch, Date::parse('2026-12-27T14:00:00Z'));
    eq(null, $outside['k21']);
});

test('prices: iqborsa and iraqgoldprice together give the dollar from one and gold from the other in one answer', function () {
    $store = new ArrayPricesStore();
    $fetch = canned(['iqborsa' => iqborsa_html(), 'iraqgoldprice' => iraqgold_html()]);
    fnx_prices_cron(both_channels_config(), $store, $fetch, Date::parse('2026-12-20T20:00:00Z'));
    $answer = json_decode((string) $store->published(), true);
    eq(168450, $answer['dollar']['iqdPer100']);
    eq([['name' => '@iqborsa', 'url' => 'https://t.me/iqborsa']], $answer['dollar']['sources']);
    eq('2026-12-20T17:53:50Z', $answer['dollar']['postedAt']);
    eq(885000, $answer['gold']['k21']);
    eq(false, array_key_exists('k18', $answer['gold']));
    eq([['name' => '@iraqgoldprice', 'url' => 'https://t.me/iraqgoldprice']], $answer['gold']['sources']);
    eq('2026-12-17T13:11:53Z', $answer['gold']['postedAt']);
});

function good_fetch(int &$channelReads = 0): callable
{
    $pages = canned(['chan_alpha' => channel_html(GOOD_POSTS), 'coins/markets' => coins_json(), 'market_chart' => '{"prices":[]}']);
    return static function (string $url) use ($pages, &$channelReads): ?string {
        if (str_contains($url, 'chan_alpha')) {
            $channelReads++;
        }
        return $pages($url);
    };
}

/** A store that already holds a good answer made at `$at`. */
function stored_prices(int $at): ArrayPricesStore
{
    $store = new ArrayPricesStore();
    fnx_prices_cron(prices_config(['chan_alpha']), $store, good_fetch(), $at);
    return $store;
}

test('prices self-refresh: a young answer is served as stored and nothing is queued', function () {
    $at = Date::parse('2026-10-22T08:00:00Z');
    $store = stored_prices($at);
    $queued = [];
    $served = fnx_prices_serve(prices_config(['chan_alpha']), make_request('GET', '/prices'), $store, canned([]), $at + 19 * 60_000, static function (callable $job) use (&$queued): void {
        $queued[] = $job;
    });
    eq(200, $served->status);
    eq(0, count($queued));
});

test('prices self-refresh: an answer older than 20 minutes is served at once and refreshed after the response', function () {
    $at = Date::parse('2026-10-22T08:00:00Z');
    $store = stored_prices($at);
    $before = (string) $store->published();
    $reads = 0;
    $queued = [];
    $served = fnx_prices_serve(prices_config(['chan_alpha']), make_request('GET', '/prices'), $store, good_fetch($reads), $at + 21 * 60_000, static function (callable $job) use (&$queued): void {
        $queued[] = $job;
    });
    eq($before, $served->body, 'the visitor gets the stored answer');
    eq(0, $reads, 'nothing is read before the response');
    eq(1, count($queued));
    $queued[0]();
    eq(1, $reads);
    eq($at + 21 * 60_000, $store->madeAtMs);
    eq(false, $store->locked, 'the lock is freed');
});

test('prices self-refresh: two refreshes at once run once', function () {
    $at = Date::parse('2026-10-22T08:00:00Z');
    $store = stored_prices($at);
    $now = $at + 30 * 60_000;
    $reads = 0;
    $inner = null;
    $pages = good_fetch($reads);
    // The second visitor arrives while the first is reading the channel.
    $fetch = static function (string $url) use (&$inner, $pages, $store, $now): ?string {
        if (str_contains($url, 'chan_alpha')) {
            $inner = fnx_prices_refresh(prices_config(['chan_alpha']), $store, static fn (string $u): ?string => null, $now);
        }
        return $pages($url);
    };
    eq(true, fnx_prices_refresh(prices_config(['chan_alpha']), $store, $fetch, $now));
    eq(false, $inner, 'the second visitor found the lock taken');
    eq(1, $reads);
    eq(false, $store->locked);
});

test('prices self-refresh: a visitor who gets the lock after a finished refresh does not repeat it', function () {
    $at = Date::parse('2026-10-22T08:00:00Z');
    $store = stored_prices($at);
    $now = $at + 30 * 60_000;
    $reads = 0;
    eq(true, fnx_prices_refresh(prices_config(['chan_alpha']), $store, good_fetch($reads), $now));
    eq(false, fnx_prices_refresh(prices_config(['chan_alpha']), $store, good_fetch($reads), $now + 1000));
    eq(1, $reads);
});

test('prices self-refresh: a failed refresh keeps the old price and nobody tries again for 5 minutes', function () {
    $at = Date::parse('2026-10-22T08:00:00Z');
    $store = stored_prices($at);
    $before = (string) $store->published();
    $failedAt = $at + 30 * 60_000;
    eq(true, fnx_prices_refresh(prices_config(['chan_alpha']), $store, canned([]), $failedAt));
    eq(148500, $store->state['dollar']['v']);
    eq(148500, json_decode((string) $store->published(), true)['dollar']['iqdPer100']);
    eq(false, $store->runs[count($store->runs) - 1]['ok']);
    $reads = 0;
    eq(false, fnx_prices_refresh(prices_config(['chan_alpha']), $store, good_fetch($reads), $failedAt + 4 * 60_000));
    eq(0, $reads, 'still waiting');
    eq(true, fnx_prices_refresh(prices_config(['chan_alpha']), $store, good_fetch($reads), $failedAt + 5 * 60_000));
    eq(1, $reads);
    ok($before !== '');
});

test('prices self-refresh: an error in the refresh does not reach the visitor and frees the lock', function () {
    $at = Date::parse('2026-10-22T08:00:00Z');
    $store = stored_prices($at);
    $queued = [];
    $served = fnx_prices_serve(prices_config(['chan_alpha']), make_request('GET', '/prices'), $store, static function (string $url): ?string {
        throw new RuntimeException('network');
    }, $at + 30 * 60_000, static function (callable $job) use (&$queued): void {
        $queued[] = $job;
    });
    eq(200, $served->status);
    $queued[0]();
    eq(false, $store->locked);
    eq(false, $store->runs[count($store->runs) - 1]['ok']);
});

test('prices self-refresh: with nothing stored the refresh runs before the answer', function () {
    $store = new ArrayPricesStore();
    $now = Date::parse('2026-10-22T08:00:00Z');
    $served = fnx_prices_serve(prices_config(['chan_alpha']), make_request('GET', '/prices'), $store, good_fetch(), $now, static function (callable $job): void {
        throw new AssertionError('nothing to defer');
    });
    eq(200, $served->status);
    eq(148500, json_decode($served->body, true)['dollar']['iqdPer100']);
});

test('prices self-refresh: a POST refreshes nothing', function () {
    $at = Date::parse('2026-10-22T08:00:00Z');
    $store = stored_prices($at);
    $served = fnx_prices_serve(prices_config(['chan_alpha']), make_request('POST', '/prices'), $store, canned([]), $at + 60 * 60_000, static function (callable $job): void {
        throw new AssertionError('no refresh on POST');
    });
    eq(404, $served->status);
});

test('prices self-refresh: the cron run refreshes a young answer but not while the lock is held', function () {
    $at = Date::parse('2026-10-22T08:00:00Z');
    $store = stored_prices($at);
    $reads = 0;
    eq(true, fnx_prices_refresh(prices_config(['chan_alpha']), $store, good_fetch($reads), $at + 60_000, false));
    $store->tryLock();
    eq(false, fnx_prices_refresh(prices_config(['chan_alpha']), $store, good_fetch($reads), $at + 120_000, false));
    eq(1, $reads);
});

/** Tiny time helper for the tests. */
final class Date
{
    public static function parse(string $iso): int
    {
        return (int) (strtotime($iso) * 1000);
    }
}

test('prices: a database error inside saveState rolls back, the failed run is kept and the retry pause starts', function () {
    $config = new Config(['db' => ['dsn' => 'sqlite::memory:'], 'prices' => ['telegram_channels' => []]]);
    $pdo = $config->pdo();
    $pdo->exec('CREATE TABLE prices_latest (id INT PRIMARY KEY, updated_ms INT, dollar, dollar_sources, dollar_at_ms, k21, k21_sources, k21_at_ms, k18, k18_sources, k18_at_ms)');
    $pdo->exec('CREATE TABLE prices_history (series, t_ms, value)');
    $pdo->exec('CREATE TABLE prices_cron_runs (id INTEGER PRIMARY KEY AUTOINCREMENT, ran_at_ms, ok, error)');
    $pdo->exec('CREATE TABLE prices_published (id INT PRIMARY KEY, body, made_at_ms)');
    $store = new PdoPricesStore($pdo);
    $coins = '[{"id":"bitcoin","symbol":"btc","name":"B","current_price":1}]';
    $thrown = false;
    try {
        fnx_prices_cron($config, $store, fn (string $url) => str_contains($url, 'markets') ? $coins : null, 1000);
    } catch (Throwable) {
        $thrown = true;
    }
    ok($thrown, 'the error is thrown again');
    ok(!$pdo->inTransaction(), 'no transaction left open');
    eq(['ranAtMs' => 1000, 'ok' => false], $store->lastRun(), 'the failed run is kept');
    ok(!fnx_prices_stale($store->lastRun(), 1000 + 60_000), 'the pause has started');
    eq('0', (string) $pdo->query('SELECT COUNT(*) FROM prices_latest')->fetchColumn(), 'the half-saved state is gone');
});
