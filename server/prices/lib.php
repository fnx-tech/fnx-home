<?php
declare(strict_types=1);

/**
 * S2: reading prices. `fnx_prices_run` is what the cron job calls; every function here takes its inputs
 * (page text, the clock, a fetcher) so tests can run it on saved samples.
 */

const FNX_HISTORY_DAYS = 30;
/** One history point every 3 hours is enough for a 30-day graph and keeps the table small. */
const FNX_HISTORY_STEP_MS = 3 * 3600 * 1000;

/** Arabic-Indic and Persian digits become 0-9. */
function fnx_western_digits(string $text): string
{
    return strtr($text, [
        '٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4', '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9',
        '۰' => '0', '۱' => '1', '۲' => '2', '۳' => '3', '۴' => '4', '۵' => '5', '۶' => '6', '۷' => '7', '۸' => '8', '۹' => '9',
    ]);
}

/**
 * The text of each post on a `t.me/s/<channel>` page, oldest first.
 * With `$notBeforeMs`, a post older than it, or one whose time cannot be read, is left out.
 *
 * @return string[]
 */
function fnx_telegram_posts(string $html, ?int $notBeforeMs = null): array
{
    return array_column(fnx_telegram_entries($html, $notBeforeMs), 'text');
}

/**
 * Each post's text and time (null when the page shows none), oldest first; `$notBeforeMs` as in `fnx_telegram_posts`.
 *
 * @return array<int,array{text:string,atMs:?int}>
 */
function fnx_telegram_entries(string $html, ?int $notBeforeMs = null): array
{
    $blocks = preg_split('~(?=<div class="tgme_widget_message_wrap)~', $html) ?: [];
    $posts = [];
    foreach ($blocks as $block) {
        if (preg_match('~<div class="tgme_widget_message_text[^"]*"[^>]*>(.*?)</div>~s', $block, $m) !== 1) {
            continue;
        }
        $at = preg_match('~<time[^>]*datetime="([^"]+)"~', $block, $t) === 1 ? strtotime($t[1]) : false;
        if ($notBeforeMs !== null && ($at === false || $at * 1000 < $notBeforeMs)) {
            continue;
        }
        $text = preg_replace('~<br\s*/?>~i', "\n", $m[1]) ?? $m[1];
        $text = html_entity_decode(strip_tags($text), ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $text = trim(fnx_western_digits($text));
        if ($text !== '') {
            $posts[] = ['text' => $text, 'atMs' => $at === false ? null : $at * 1000];
        }
    }
    return $posts;
}

/**
 * Whole numbers in a line, thousands separators removed: "148,500", "148.500", "148٬500" and "148500" all give 148500.
 *
 * @return int[]
 */
function fnx_numbers(string $line): array
{
    preg_match_all('~\d{1,3}(?:[,٬.]\d{3})+|\d+~u', $line, $m);
    return array_map(static fn (string $n): int => (int) preg_replace('~\D~', '', $n), $m[0]);
}

/** The first number in a line that lies inside `[min, max]`, or null. @param int[] $bounds */
function fnx_first_in_bounds(string $line, array $bounds): ?int
{
    foreach (fnx_numbers($line) as $n) {
        if ($n >= $bounds[0] && $n <= $bounds[1]) {
            return $n;
        }
    }
    return null;
}

/**
 * The dollar's price per 100 dollars in dinars, from the newest post that states it.
 * A line counts when it names the dollar and holds a number inside the bounds; a post whose first line
 * names the dollar ("سعر الدولار - بغداد" with the number on a line of its own) gives its first number inside the bounds.
 *
 * @param string[] $posts oldest first
 * @param int[]    $bounds [min, max]
 */
function fnx_extract_dollar(array $posts, array $bounds): ?int
{
    foreach (array_reverse($posts) as $post) {
        foreach (preg_split('~\R~u', $post) ?: [] as $line) {
            if (preg_match('~دولار|USD|\$~iu', $line) === 1) {
                $value = fnx_first_in_bounds($line, $bounds);
                if ($value !== null) {
                    return $value;
                }
            }
        }
        $lines = preg_split('~\R~u', $post) ?: [];
        if (preg_match('~دولار|USD|\$~iu', $lines[0] ?? '') === 1) {
            $value = fnx_first_in_bounds(implode("\n", array_slice($lines, 1)), $bounds);
            if ($value !== null) {
                return $value;
            }
        }
    }
    return null;
}

/** True when the line names a karat: 24, 22, 21, 18, 14, 12 or 9 standing alone, or any number after the word عيار (Arabic-Indic digits too). */
function fnx_names_karat(string $line): bool
{
    $digits = ['٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4', '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9',
        '۰' => '0', '۱' => '1', '۲' => '2', '۳' => '3', '۴' => '4', '۵' => '5', '۶' => '6', '۷' => '7', '۸' => '8', '۹' => '9'];
    $ascii = strtr($line, $digits);
    return preg_match('~(?<![\d.,/:-])(?:24|22|21|18|14|12|9)(?![\d.,/-]|:\d)~', $ascii) === 1
        || preg_match('~عيار\s*[:：=-]?\s*\d~u', $ascii) === 1;
}

/**
 * Gold per mithqal in dinars for one karat (21 or 18), from the newest post with a line like "عيار 21: 495,000".
 * For karat 21, a line naming the mithqal with no karat ("سعر بيع المثقال الآن: 885,000 دينار عراقي") also counts.
 *
 * @param string[] $posts oldest first
 * @param int[]    $bounds
 */
function fnx_extract_gold(array $posts, int $karat, array $bounds): ?int
{
    foreach (array_reverse($posts) as $post) {
        foreach (preg_split('~\R~u', $post) ?: [] as $line) {
            if (preg_match('~(?<!\d)' . $karat . '(?!\d)(.*)$~u', $line, $m) === 1
                || ($karat === 21 && preg_match('~مثقال~u', $line) === 1 && !fnx_names_karat($line) && preg_match('~^(.*)$~u', $line, $m) === 1)) {
                $value = fnx_first_in_bounds($m[1], $bounds);
                if ($value !== null) {
                    return $value;
                }
            }
        }
    }
    return null;
}

/**
 * Several channels' values for one price become one: the values far from the middle one are dropped as outliers,
 * and the middle of the rest wins. Two channels that disagree cannot be told apart, so the one nearer the last
 * good price is kept, or nothing is published when there is no last price to judge by.
 *
 * @param array<string,int|float> $values channel => value
 * @return array{value:float|int,channels:string[]}|null
 */
function fnx_combine(array $values, float $outlierPercent, int $minSources, int|float|null $last): ?array
{
    if (count($values) === 0) {
        return null;
    }
    $sorted = $values;
    asort($sorted);
    $list = array_values($sorted);
    $count = count($list);
    $median = $count % 2 === 1 ? $list[intdiv($count, 2)] : ($list[$count / 2 - 1] + $list[$count / 2]) / 2;

    $kept = array_filter($values, static fn ($v): bool => abs($v - $median) / $median * 100 <= $outlierPercent);
    if ($count === 2 && count($kept) < 2) {
        if ($last === null) {
            return null;
        }
        $nearest = array_search(min(array_map(static fn ($v) => abs($v - $last), $values)), array_map(static fn ($v) => abs($v - $last), $values), true);
        $kept = [(string) $nearest => $values[$nearest]];
    }
    if (count($kept) < max(1, $minSources)) {
        return null;
    }
    $keptValues = array_values($kept);
    sort($keptValues);
    $n = count($keptValues);
    $value = $n % 2 === 1 ? $keptValues[intdiv($n, 2)] : (int) round(($keptValues[$n / 2 - 1] + $keptValues[$n / 2]) / 2);
    return ['value' => $value, 'channels' => array_map('strval', array_keys($kept))];
}

/** Add a point when the last one is a step old; drop points older than 30 days. @param array<int,array{t:int,v:int|float}> $points */
function fnx_history_add(array $points, int $nowMs, int|float $value): array
{
    $last = $points === [] ? null : $points[count($points) - 1];
    if ($last === null || $nowMs - $last['t'] >= FNX_HISTORY_STEP_MS) {
        $points[] = ['t' => $nowMs, 'v' => $value];
    }
    $cut = $nowMs - FNX_HISTORY_DAYS * 86_400_000;
    return array_values(array_filter($points, static fn (array $p): bool => $p['t'] >= $cut));
}

/** Percent change against the point nearest 24 hours ago among those at least 20 hours old; 0 when there is none. @param array<int,array{t:int,v:int|float}> $points */
function fnx_change24h(array $points, int $nowMs, int|float $current): float
{
    $target = $nowMs - 24 * 3600 * 1000;
    $best = null;
    foreach ($points as $p) {
        if ($p['t'] <= $nowMs - 20 * 3600 * 1000 && ($best === null || abs($p['t'] - $target) < abs($best['t'] - $target))) {
            $best = $p;
        }
    }
    if ($best === null || $best['v'] == 0) {
        return 0.0;
    }
    return round(($current - $best['v']) / $best['v'] * 100, 2);
}

/**
 * The top coins by market value, stablecoins left out.
 *
 * @param string[] $stablecoins coin ids
 * @return array<int,array{id:string,symbol:string,name:string,usd:float|int,change24h:float}>
 */
function fnx_parse_coins(string $json, array $stablecoins, int $count): array
{
    $list = json_decode($json, true);
    if (!is_array($list)) {
        return [];
    }
    $coins = [];
    foreach ($list as $item) {
        if (!is_array($item) || !isset($item['id'], $item['symbol'], $item['name'], $item['current_price'])) {
            continue;
        }
        if (in_array($item['id'], $stablecoins, true) || !is_numeric($item['current_price'])) {
            continue;
        }
        $coins[] = [
            'id' => (string) $item['id'],
            'symbol' => strtoupper((string) $item['symbol']),
            'name' => (string) $item['name'],
            'usd' => $item['current_price'] + 0,
            'change24h' => round((float) ($item['price_change_percentage_24h'] ?? 0), 2),
        ];
        if (count($coins) >= $count) {
            break;
        }
    }
    return $coins;
}

/** @return array<int,array{t:int,v:float|int}> from CoinGecko's `market_chart` answer */
function fnx_parse_chart(string $json): array
{
    $data = json_decode($json, true);
    $points = [];
    foreach (is_array($data) && is_array($data['prices'] ?? null) ? $data['prices'] : [] as $row) {
        if (is_array($row) && count($row) === 2 && is_numeric($row[0]) && is_numeric($row[1])) {
            $points[] = ['t' => (int) $row[0], 'v' => $row[1] + 0];
        }
    }
    return $points;
}

/** @return array<string,mixed> */
function fnx_prices_empty_state(): array
{
    return [
        'dollar' => null, 'k21' => null, 'k18' => null, 'coins' => [], 'updatedAtMs' => 0,
        'history' => ['dollar' => [], 'k21' => [], 'coins' => []],
    ];
}

/**
 * One cron run: read every channel and CoinGecko, fold the results into the last good state, return the new state.
 * A failed read keeps what was there, so the last good price is served until a new good one arrives.
 *
 * @param array<string,mixed> $state
 * @param callable(string):?string $fetch
 * @return array<string,mixed>
 */
function fnx_prices_run(Config $config, array $state, callable $fetch, int $nowMs): array
{
    $reads = [];
    foreach ((array) $config->get('prices.telegram_channels', []) as $key => $value) {
        [$name, $what] = is_int($key) ? [$value, ['dollar', 'gold']] : [$key, (array) $value];
        if (is_string($name) && preg_match('~^[A-Za-z][A-Za-z0-9_]{4,31}$~', $name) === 1) {
            $reads[$name] = $what;
        }
    }
    $channels = array_keys($reads);
    $dollarBounds = (array) $config->get('prices.dollar_bounds', [100000, 250000]);
    $goldBounds = (array) $config->get('prices.gold_bounds', [100000, 5000000]);
    $percent = (float) $config->get('prices.outlier_percent', 3.0);
    $min = (int) $config->get('prices.min_sources', 1);
    $dollarNotBefore = $nowMs - (int) round((float) $config->get('prices.max_post_age_hours', 48) * 3_600_000);
    $goldNotBefore = $nowMs - (int) round((float) $config->get('prices.gold_max_post_age_hours', 240) * 3_600_000);

    $dollar = $k21 = $k18 = [];
    $postedAt = ['dollar' => [], 'k21' => [], 'k18' => []];
    $newest = static function (array $entries, callable $extract): ?array {
        foreach (array_reverse($entries) as $entry) {
            if (($v = $extract([$entry['text']])) !== null) {
                return [$v, $entry['atMs']];
            }
        }
        return null;
    };
    foreach ($reads as $channel => $what) {
        $html = $fetch('https://t.me/s/' . $channel);
        if ($html === null) {
            continue;
        }
        if (in_array('dollar', $what, true)) {
            $found = $newest(fnx_telegram_entries($html, $dollarNotBefore), static fn (array $p) => fnx_extract_dollar($p, $dollarBounds));
            if ($found !== null) {
                [$dollar[$channel], $postedAt['dollar'][$channel]] = $found;
            }
        }
        if (in_array('gold', $what, true)) {
            $entries = fnx_telegram_entries($html, $goldNotBefore);
            if (($found = $newest($entries, static fn (array $p) => fnx_extract_gold($p, 21, $goldBounds))) !== null) {
                [$k21[$channel], $postedAt['k21'][$channel]] = $found;
            }
            if (($found = $newest($entries, static fn (array $p) => fnx_extract_gold($p, 18, $goldBounds))) !== null) {
                [$k18[$channel], $postedAt['k18'][$channel]] = $found;
            }
        }
    }
    /** The newest post time among the channels a combined price came from; null when none shows a time. */
    $atOf = static function (string $name, array $kept) use ($postedAt): ?int {
        $times = array_filter(array_map(static fn (string $c) => $postedAt[$name][$c] ?? null, $kept), static fn ($t) => $t !== null);
        return $times === [] ? null : max($times);
    };

    $sources = static fn (array $names): array => array_map(
        static fn (string $c): array => ['name' => '@' . $c, 'url' => 'https://t.me/' . $c],
        $names,
    );
    $changed = false;
    $changedDollar = $changedK21 = $changedK18 = false;
    if (($r = fnx_combine($dollar, $percent, $min, $state['dollar']['v'] ?? null)) !== null) {
        $changedDollar = true;
        $state['dollar'] = ['v' => $r['value'], 'sources' => $sources($r['channels']), 'atMs' => $atOf('dollar', $r['channels'])];
        $state['history']['dollar'] = fnx_history_add($state['history']['dollar'], $nowMs, $r['value']);
        $changed = true;
    }
    if (($r = fnx_combine($k21, $percent, $min, $state['k21']['v'] ?? null)) !== null) {
        $changedK21 = true;
        $state['k21'] = ['v' => $r['value'], 'sources' => $sources($r['channels']), 'atMs' => $atOf('k21', $r['channels'])];
        $state['history']['k21'] = fnx_history_add($state['history']['k21'], $nowMs, $r['value']);
        $changed = true;
    }
    if (($r = fnx_combine($k18, $percent, $min, $state['k18']['v'] ?? null)) !== null) {
        $changedK18 = true;
        $state['k18'] = ['v' => $r['value'], 'sources' => $sources($r['channels']), 'atMs' => $atOf('k18', $r['channels'])];
        $changed = true;
    }

    $state['read'] = ['dollar' => $dollar !== [] && $changedDollar, 'k21' => $k21 !== [] && $changedK21, 'k18' => $k18 !== [] && $changedK18, 'channels' => $channels];

    $count = (int) $config->get('prices.coin_count', 3);
    $json = $fetch('https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=20&page=1&sparkline=false&price_change_percentage=24h');
    $coins = $json === null ? [] : fnx_parse_coins($json, (array) $config->get('prices.stablecoins', []), $count);
    if ($coins !== []) {
        $state['coins'] = $coins;
        $kept = [];
        foreach ($coins as $coin) {
            $points = $state['history']['coins'][$coin['id']] ?? [];
            if ($points === []) {
                $chart = $fetch('https://api.coingecko.com/api/v3/coins/' . rawurlencode($coin['id']) . '/market_chart?vs_currency=usd&days=' . FNX_HISTORY_DAYS . '&interval=daily');
                $points = $chart === null ? [] : fnx_parse_chart($chart);
            }
            $kept[$coin['id']] = fnx_history_add($points, $nowMs, $coin['usd']);
        }
        // A coin that left the top list loses its history, so the table does not grow forever.
        $state['history']['coins'] = $kept;
        $changed = true;
    }

    if ($changed) {
        $state['updatedAtMs'] = $nowMs;
    }
    return $state;
}

/**
 * The answer of `GET /prices` from a state, or null while no price was ever read (the endpoint then answers 503).
 * A price never read is left out: no `dollar` object without the dollar, no `gold` object without any gold,
 * no `k21` or `k18` key without that karat, and no gold `change24h` without gold 21. Coins may be empty.
 * `postedAt` is the time of the channel post the price came from, left out when the post showed no time.
 *
 * @param array<string,mixed> $state
 * @return array<string,mixed>|null
 */
function fnx_prices_answer(array $state, string $coinSourceUrl = 'https://www.coingecko.com'): ?array
{
    $hasDollar = isset($state['dollar']['v']);
    $hasK21 = isset($state['k21']['v']);
    $hasK18 = isset($state['k18']['v']);
    if (!$hasDollar && !$hasK21 && !$hasK18 && $state['coins'] === []) {
        return null;
    }
    $now = (int) $state['updatedAtMs'];
    $history = $state['history'];
    $answer = ['updatedAt' => gmdate('Y-m-d\TH:i:s\Z', intdiv($now, 1000))];
    if ($hasDollar) {
        $answer['dollar'] = [
            'iqdPer100' => $state['dollar']['v'],
            'change24h' => fnx_change24h($history['dollar'], $now, $state['dollar']['v']),
            'sources' => $state['dollar']['sources'],
        ];
        if (isset($state['dollar']['atMs'])) {
            $answer['dollar']['postedAt'] = gmdate('Y-m-d\TH:i:s\Z', intdiv((int) $state['dollar']['atMs'], 1000));
        }
    }
    if ($hasK21 || $hasK18) {
        $gold = [];
        if ($hasK21) {
            $gold['k21'] = $state['k21']['v'];
        }
        if ($hasK18) {
            $gold['k18'] = $state['k18']['v'];
        }
        if ($hasK21) {
            $gold['change24h'] = fnx_change24h($history['k21'], $now, $state['k21']['v']);
        }
        $gold['sources'] = $state[$hasK21 ? 'k21' : 'k18']['sources'];
        if (isset($state[$hasK21 ? 'k21' : 'k18']['atMs'])) {
            $gold['postedAt'] = gmdate('Y-m-d\TH:i:s\Z', intdiv((int) $state[$hasK21 ? 'k21' : 'k18']['atMs'], 1000));
        }
        $answer['gold'] = $gold;
    }
    $answer['coins'] = $state['coins'];
    $answer['history'] = [
        'dollar' => $history['dollar'],
        // An empty list would encode as [] where the contract says an object.
        'coins' => (object) $history['coins'],
    ];
    $answer['coinSource'] = ['name' => 'CoinGecko', 'url' => $coinSourceUrl];
    return $answer;
}

interface PricesStore
{
    /** The saved state, or the empty state before the first run. @return array<string,mixed> */
    public function loadState(): array;

    /** Replace the saved state. History of a coin missing from `history.coins` is dropped. @param array<string,mixed> $state */
    public function saveState(array $state): void;

    /** Replace the published answer body. */
    public function publish(string $body, int $madeAtMs): void;

    /** The published answer body, or null when none was ever published. */
    public function published(): ?string;

    /** Note one cron run. Only the newest 100 runs are kept. */
    public function recordRun(int $ranAtMs, bool $ok, ?string $error): void;
}

/** What a refresh started by a visitor needs on top of the cron job's store. */
interface PricesRefreshStore extends PricesStore
{
    /** The newest noted run, or null before the first. @return array{ranAtMs:int,ok:bool}|null */
    public function lastRun(): ?array;

    /** Take the one refresh lock without waiting; false when another request holds it. */
    public function tryLock(): bool;

    public function unlock(): void;
}

/** An integral float comes back as an int, so a stored 148500 is encoded as 148500, not 148500.0. */
function fnx_prices_number(mixed $value): int|float
{
    $number = (float) $value;
    return $number == floor($number) && abs($number) < 1e15 ? (int) $number : $number;
}

/** State in `prices_latest`, `prices_coins` and `prices_history`; the answer in `prices_published`. */
final class PdoPricesStore implements PricesRefreshStore
{
    private const READINGS = ['dollar', 'k21', 'k18'];

    public function __construct(private readonly PDO $pdo)
    {
    }

    public function loadState(): array
    {
        $state = fnx_prices_empty_state();
        $row = $this->pdo->query('SELECT * FROM prices_latest WHERE id = 1')->fetch(PDO::FETCH_ASSOC);
        if ($row === false) {
            return $state;
        }
        $state['updatedAtMs'] = (int) $row['updated_ms'];
        foreach (self::READINGS as $name) {
            if ($row[$name] !== null) {
                $state[$name] = [
                    'v' => fnx_prices_number($row[$name]),
                    'sources' => json_decode((string) $row[$name . '_sources'], true) ?? [],
                    'atMs' => $row[$name . '_at_ms'] === null ? null : (int) $row[$name . '_at_ms'],
                ];
            }
        }
        foreach ($this->pdo->query('SELECT coin_id, symbol, name, usd, change24h FROM prices_coins ORDER BY position')->fetchAll(PDO::FETCH_ASSOC) as $coin) {
            $state['coins'][] = [
                'id' => (string) $coin['coin_id'],
                'symbol' => (string) $coin['symbol'],
                'name' => (string) $coin['name'],
                'usd' => fnx_prices_number($coin['usd']),
                'change24h' => (float) $coin['change24h'],
            ];
        }
        foreach ($this->pdo->query('SELECT series, t_ms, value FROM prices_history ORDER BY series, t_ms')->fetchAll(PDO::FETCH_ASSOC) as $point) {
            $series = (string) $point['series'];
            $entry = ['t' => (int) $point['t_ms'], 'v' => fnx_prices_number($point['value'])];
            if (str_starts_with($series, 'coin:')) {
                $state['history']['coins'][substr($series, 5)][] = $entry;
            } elseif ($series === 'dollar' || $series === 'k21') {
                $state['history'][$series][] = $entry;
            }
        }
        return $state;
    }

    public function saveState(array $state): void
    {
        fnx_in_transaction($this->pdo, function () use ($state): void {
            $values = [(int) $state['updatedAtMs']];
            foreach (self::READINGS as $name) {
                $values[] = $state[$name]['v'] ?? null;
                $values[] = isset($state[$name]) ? json_encode($state[$name]['sources'], JSON_THROW_ON_ERROR) : null;
                $values[] = $state[$name]['atMs'] ?? null;
            }
            $this->pdo->prepare(
                'REPLACE INTO prices_latest (id, updated_ms, dollar, dollar_sources, dollar_at_ms, k21, k21_sources, k21_at_ms, k18, k18_sources, k18_at_ms)'
                . ' VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            )->execute($values);

            $this->pdo->exec('DELETE FROM prices_coins');
            $coin = $this->pdo->prepare('INSERT INTO prices_coins (position, coin_id, symbol, name, usd, change24h) VALUES (?, ?, ?, ?, ?, ?)');
            foreach (array_values($state['coins']) as $position => $item) {
                $coin->execute([$position, $item['id'], $item['symbol'], $item['name'], $item['usd'], $item['change24h']]);
            }

            $this->pdo->exec('DELETE FROM prices_history');
            $point = $this->pdo->prepare('INSERT INTO prices_history (series, t_ms, value) VALUES (?, ?, ?)');
            $series = ['dollar' => $state['history']['dollar'], 'k21' => $state['history']['k21']];
            foreach ($state['history']['coins'] as $id => $points) {
                $series['coin:' . $id] = $points;
            }
            foreach ($series as $name => $points) {
                foreach ($points as $p) {
                    $point->execute([$name, $p['t'], $p['v']]);
                }
            }
        });
    }

    public function publish(string $body, int $madeAtMs): void
    {
        $this->pdo->prepare('REPLACE INTO prices_published (id, body, made_at_ms) VALUES (1, ?, ?)')->execute([$body, $madeAtMs]);
    }

    public function published(): ?string
    {
        $statement = $this->pdo->query('SELECT body FROM prices_published WHERE id = 1');
        $body = $statement->fetchColumn();
        return is_string($body) && $body !== '' ? $body : null;
    }

    public function recordRun(int $ranAtMs, bool $ok, ?string $error): void
    {
        $this->pdo->prepare('INSERT INTO prices_cron_runs (ran_at_ms, ok, error) VALUES (?, ?, ?)')->execute([$ranAtMs, $ok ? 1 : 0, $error]);
        $this->pdo->exec(
            'DELETE FROM prices_cron_runs WHERE id <= (SELECT id FROM (SELECT id FROM prices_cron_runs ORDER BY id DESC LIMIT 1 OFFSET 100) AS old)',
        );
    }

    public function lastRun(): ?array
    {
        $row = $this->pdo->query('SELECT ran_at_ms, ok FROM prices_cron_runs ORDER BY id DESC LIMIT 1')->fetch(PDO::FETCH_ASSOC);
        return $row === false ? null : ['ranAtMs' => (int) $row['ran_at_ms'], 'ok' => (int) $row['ok'] === 1];
    }

    /** A MySQL named lock belongs to the connection, so it is freed if the request dies. */
    public function tryLock(): bool
    {
        return (int) $this->pdo->query("SELECT GET_LOCK('fnx_prices_refresh', 0)")->fetchColumn() === 1;
    }

    public function unlock(): void
    {
        $this->pdo->query("SELECT RELEASE_LOCK('fnx_prices_refresh')")->fetchColumn();
    }
}

final class ArrayPricesStore implements PricesRefreshStore
{
    public bool $locked = false;

    /** @var array<string,mixed>|null */
    public ?array $state = null;
    public ?string $body = null;
    public ?int $madeAtMs = null;
    /** @var array<int,array{ranAtMs:int,ok:bool,error:?string}> oldest first */
    public array $runs = [];

    public function loadState(): array
    {
        return $this->state ?? fnx_prices_empty_state();
    }

    public function saveState(array $state): void
    {
        $this->state = $state;
    }

    public function publish(string $body, int $madeAtMs): void
    {
        $this->body = $body;
        $this->madeAtMs = $madeAtMs;
    }

    public function published(): ?string
    {
        return $this->body === null || $this->body === '' ? null : $this->body;
    }

    public function recordRun(int $ranAtMs, bool $ok, ?string $error): void
    {
        $this->runs[] = ['ranAtMs' => $ranAtMs, 'ok' => $ok, 'error' => $error];
        $this->runs = array_slice($this->runs, -100);
    }

    public function lastRun(): ?array
    {
        $run = $this->runs === [] ? null : $this->runs[count($this->runs) - 1];
        return $run === null ? null : ['ranAtMs' => $run['ranAtMs'], 'ok' => $run['ok']];
    }

    public function tryLock(): bool
    {
        if ($this->locked) {
            return false;
        }
        return $this->locked = true;
    }

    public function unlock(): void
    {
        $this->locked = false;
    }
}

/**
 * What the cron job does: run, save the state, and publish the answer once any price is known.
 * Every run is noted for the admin page. Failed: an exception (thrown again) or a run that read neither
 * the dollar nor any gold; its note names all three. Ok with a note: a price that is held from an earlier run
 * was not read now; a price never read is not mentioned.
 */
function fnx_prices_cron(Config $config, PricesStore $store, callable $fetch, int $nowMs): void
{
    try {
        $state = fnx_prices_run($config, $store->loadState(), $fetch, $nowMs);
        $read = $state['read'];
        unset($state['read']);
        $store->saveState($state);
        $answer = fnx_prices_answer($state);
        if ($answer !== null) {
            $store->publish(Response::json($answer)->body, $nowMs);
        }
    } catch (Throwable $error) {
        $store->recordRun($nowMs, false, mb_substr($error->getMessage(), 0, 500));
        throw $error;
    }
    $from = $read['channels'] === [] ? 'no channels configured' : implode(', ', array_map(static fn (string $c): string => '@' . $c, $read['channels']));
    $missing = [];
    $failed = !$read['dollar'] && !$read['k21'] && !$read['k18'];
    foreach (['dollar' => 'dollar', 'k21' => 'gold 21', 'k18' => 'gold 18'] as $key => $label) {
        if (!$read[$key] && ($failed || $state[$key] !== null)) {
            $missing[] = "no $label price read from: $from";
        }
    }
    $store->recordRun($nowMs, !$failed, $missing === [] ? null : mb_substr(implode('; ', $missing), 0, 500));
}

/** A stored answer older than this is refreshed by the next visitor. */
const FNX_PRICES_MAX_AGE_MS = 20 * 60 * 1000;
/** After a failed refresh nobody tries again for this long. */
const FNX_PRICES_RETRY_MS = 5 * 60 * 1000;

/** True when the newest run is older than 20 minutes, or failed more than 5 minutes ago, or there was none. @param array{ranAtMs:int,ok:bool}|null $last */
function fnx_prices_stale(?array $last, int $nowMs): bool
{
    if ($last === null) {
        return true;
    }
    return $nowMs - $last['ranAtMs'] >= ($last['ok'] ? FNX_PRICES_MAX_AGE_MS : FNX_PRICES_RETRY_MS);
}

/**
 * One refresh at a time across visitors and the cron job: the caller that cannot take the lock does nothing, and the
 * run is checked again once the lock is held, so a refresh that just finished is not repeated. With `$onlyIfStale`
 * false (the cron job) a fresh answer is refreshed anyway. Returns true when a run happened; a thrown error is
 * noted by `fnx_prices_cron` and thrown again here after the lock is freed.
 *
 * @param callable(string):?string $fetch
 */
function fnx_prices_refresh(Config $config, PricesRefreshStore $store, callable $fetch, int $nowMs, bool $onlyIfStale = true): bool
{
    if ($onlyIfStale && !fnx_prices_stale($store->lastRun(), $nowMs)) {
        return false;
    }
    if (!$store->tryLock()) {
        return false;
    }
    try {
        if ($onlyIfStale && !fnx_prices_stale($store->lastRun(), $nowMs)) {
            return false;
        }
        fnx_prices_cron($config, $store, $fetch, $nowMs);
        return true;
    } finally {
        $store->unlock();
    }
}

/**
 * `GET /prices` with self-refresh. The stored answer is returned at once; a refresh of an old one is handed to
 * `$defer`, which runs it after the response is sent. While nothing is stored there is nothing to return at once,
 * so the refresh runs first. A failed refresh never changes the answer.
 *
 * @param callable(string):?string $fetch
 * @param callable(callable():void):void $defer
 */
function fnx_prices_serve(Config $config, Request $request, PricesRefreshStore $store, callable $fetch, int $nowMs, callable $defer): Response
{
    if ($request->method !== 'GET') {
        return fnx_prices_handle($request, $store);
    }
    $refresh = static function () use ($config, $store, $fetch, $nowMs): void {
        try {
            fnx_prices_refresh($config, $store, $fetch, $nowMs);
        } catch (Throwable) {
            // The failure is already noted by the run; the stored answer stays.
        }
    };
    try {
        if ($store->published() === null) {
            $refresh();
        } elseif (fnx_prices_stale($store->lastRun(), $nowMs)) {
            $defer($refresh);
        }
    } catch (Throwable) {
        // A store that cannot answer here still gets the plain answer below.
    }
    return fnx_prices_handle($request, $store);
}

/** `GET /prices`: the published body as it was made; 503 while none exists. */
function fnx_prices_handle(Request $request, PricesStore $store): Response
{
    if (($wrong = fnx_only($request, 'GET')) !== null) {
        return $wrong;
    }
    $json = $store->published();
    if ($json === null) {
        return Response::error(503, 'no_data');
    }
    return Response::raw($json, 200, Response::cache(900));
}
