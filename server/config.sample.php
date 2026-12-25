<?php
declare(strict_types=1);

/**
 * Copy this file to `fnx-config.php` OUTSIDE the web root (one folder above `public_html/`), or anywhere and
 * point the `FNX_CONFIG` environment variable at it. Never put real values in this sample.
 */
return [
    // The only origin that may read an answer.
    'origin' => 'https://fnx.tools',
    // The path the endpoints are served under (https://fnx.tools/api/...).
    'base_path' => '/api',
    // A long random text. Hashes of addresses and emails are keyed with it, so keep it private and do not change it casually.
    'secret' => 'CHANGE-ME-to-64-random-characters',
    // A folder outside the web root, writable by PHP: announcements.json and the backup snapshots.
    'data_dir' => '/home/USER/fnx-data',
    // true when the site is served through Cloudflare: the visitor's address is then read from CF-Connecting-IP, but only
    // on calls that really come from a Cloudflare address (lib/cloudflare.php). false: the connecting address is used as is.
    'behind_cloudflare' => true,

    // MySQL: prices, rate-limit counters, backup accounts, and the place and provider tables for the visitor endpoint.
    'db' => [
        'dsn' => 'mysql:host=localhost;dbname=CHANGE;charset=utf8mb4',
        'user' => 'CHANGE',
        'pass' => 'CHANGE',
    ],

    'prices' => [
        // Telegram channels (the part after t.me/), read from t.me/s/<channel>: name => what it is read for ('dollar', 'gold').
        // A plain name in the list is read for both. @iqborsa gives only the Baghdad dollar; @iraqgoldprice
        // only gold, because its dollar line is approximate and days old.
        'telegram_channels' => ['iqborsa' => ['dollar'], 'iraqgoldprice' => ['gold']],
        // A dollar post older than this many hours is not read, so a silent channel stops moving the price.
        'max_post_age_hours' => 48,
        // gold posts are read up to 10 days old, because @iraqgoldprice posts only every few days.
        'gold_max_post_age_hours' => 240,
        // A channel number outside these limits is ignored (dollar: dinars per 100 dollars; gold: dinars per mithqal).
        'dollar_bounds' => [100000, 250000],
        'gold_bounds' => [100000, 5000000],
        // A channel more than this many percent away from the middle value is dropped as an outlier.
        'outlier_percent' => 3.0,
        // How many agreeing channels are needed before a new price replaces the last good one.
        'min_sources' => 1,
        'coin_count' => 3,
        // Coin ids never shown (stablecoins).
        'stablecoins' => ['tether', 'usd-coin', 'dai', 'first-digital-usd', 'usds', 'ethena-usde', 'true-usd', 'paypal-usd', 'usdd', 'binance-usd', 'usdt0', 'usd1-wlfi', 'ripple-usd'],
    ],

    'page_info' => [
        // Calls per network per window (seconds).
        'limit' => 30,
        'window' => 600,
    ],

    'announcements' => [
        // The file the owner uploads. Default: <data_dir>/announcements.json
        'file' => null,
        // Calls per network per window (seconds). A mobile network shares one address between many people.
        'limit' => 600,
        'window' => 600,
    ],

    'visitor' => [
        // Calls per network per window (seconds); used only when a database is set.
        'limit' => 600,
        'window' => 600,
    ],

    'usage' => [
        // The tool ids that count (the ids of the tools list). Empty accepts no tool event at all.
        'allowed_tools' => [],
        // The ids of the built-in widgets. A widget added by link or file is always counted as `outside`.
        'allowed_widgets' => [],
        // The store's list, whose widget ids count too. Null: `widgets/store.json` beside the folder of this server.
        'store_list' => null,
        // Calls per network per window (seconds).
        'limit' => 1500,
        'window' => 600,
        // The interface languages that count.
        'allowed_languages' => ['en', 'ar'],
    ],

    // Matomo, where the usage events go. An empty url accepts the events and drops them.
    'matomo' => [
        // Matomo's tracking address.
        'url' => 'https://CHANGE.example.com/matomo.php',
        'site_id' => 1,
    ],

    // Mail goes through Resend when the key is set, else through PHP's mail() (which the shared host refuses). A sending-only key is enough.
    'mail' => [
        'resend_api_key' => null,
    ],

    'admin' => [
        // The only address that receives a sign-in link for /api/admin. Empty: no link is ever sent.
        'email' => 'CHANGE@example.com',
        'mail_from' => 'noreply@fnx.tools',
        'session_hours' => 24,
    ],

    'backup' => [
        // 32 random bytes, base64: `php -r "echo base64_encode(random_bytes(32)), PHP_EOL;"`. Losing it loses every snapshot.
        'key' => 'CHANGE-ME-base64-of-32-random-bytes',
        'quota_bytes' => 25 * 1024 * 1024,
        'mail_from' => 'noreply@fnx.tools',
        'session_days' => 30,
        // Code emails per hour across all callers (on top of the per-email and per-address limits).
        'codes_per_hour' => 100,
        // New accounts one network may open per day (the whole server opens at most 200, a constant in backup/lib.php).
        'new_accounts_per_day' => 5,
    ],
];
