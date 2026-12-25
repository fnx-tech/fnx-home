# server

The PHP endpoints on our hosting (prices, visitor, page info, announcements, usage events, backup, admin) and their cron job. Live at `https://fnx.tools/api/`. The contract is `contracts/server.md`; every answer matches it.

## The host

- PHP 8.3 with the `curl`, `mbstring`, `sodium` and `pdo_mysql` extensions; MySQL 8.4 (`schema.sql` creates the tables).
- PHP's `mail()` is refused for every sender, so mail goes through Resend (see "Mail").
- No cron. `GET /prices` refreshes itself (see Deploy, step 4); `prices/cron.php` is for a host that has cron.
- `data_dir` is a folder inside `api/` (`api/data`); `.htaccess` refuses every request into it.
- The base address is `https://fnx.tools/api/`, so this folder is deployed as `public_html/api/`. The visitor endpoint also needs `ipv4.fnx.tools` (an A record only) and `ipv6.fnx.tools` (an AAAA record only) pointing at the same folder.
- The Telegram channels are `prices.telegram_channels`: channel name => what it is read for (`dollar`, `gold`); a plain name is read for both. The sample has `iqborsa => [dollar]` and `iraqgoldprice => [gold]`. @iqborsa posts only the Baghdad dollar; @iraqgoldprice's own dollar line is approximate and days old, so it is read for gold only. Gold posts are read up to `gold_max_post_age_hours` (240, the channel posts every few days), the dollar up to `max_post_age_hours` (48).
- CoinGecko and DB-IP Lite are read only by the server. CoinGecko is read by the cron job; DB-IP Lite is loaded into MySQL by hand from the owner's download (`visitor/import.php`).
- The host's access log stays on for the four sites; see "No access log of our own".

## Layout

One folder per endpoint, on the shared skeleton in `lib/`.

| Folder | Endpoint | Task |
|---|---|---|
| `lib/`, `config.sample.php`, `.htaccess`, `schema.sql`, `tests/` | skeleton | S1 |
| `prices/` | `GET /prices` + `cron.php` | S2 |
| `visitor/` | `GET /visitor` + `import.php` | S3 |
| `page-info/` | `GET /page-info?url=` (`title` is the site's own name for a root address, the page title for a deeper one) | S4 |
| `announcements/` | `GET /announcements` + `validate.php` | S5 |
| `usage/` | `POST /usage` | S6 |
| `backup/` | `/backup/code`, `/session`, `/snapshots[/<id>]`, `/account` | S7 |
| `admin/` | `/admin` (HTML page for the owner), `/admin/code`, `/admin/enter`, `/admin/logout` | owner list item 23 |

## Deploy

1. Upload this folder as `public_html/api/` (leave `tests/` out).
2. The settings file is made from `config.sample.php`: `npm run build:server` in fnx-tools writes it as `config.php` in the uploaded folder, where `.htaccess` never serves it. Upload it with `npm run upload -- api` (see "Locking config.php"). By hand: `fnx-config.php` in the folder above `public_html/`, or anywhere with `FNX_CONFIG` set to its path. Fill every value: `secret` (at least 32 characters; the sample text or a missing one makes every endpoint answer `500`), `data_dir` (outside the web root, writable; holds `announcements.json` and the backup snapshots), `db`, `backup.key`.
3. Run `schema.sql` in MySQL once (prices, rate limit, backup, admin and DB-IP tables). Set `admin.email` in the config: the only address that receives a sign-in code.
4. Cron (optional, and not available on our host): `*/20 * * * * php /home/USER/public_html/api/prices/cron.php`. Without it `GET /prices` refreshes by itself: when the stored answer is older than 20 minutes, the next visitor gets it at once and the refresh runs after the response (where PHP can close the connection first, `fastcgi_finish_request`; elsewhere that visitor waits). One refresh runs at a time (the MySQL lock `fnx_prices_refresh`, shared with the cron job); after a failed one nobody tries for 5 minutes and the old answer stays. While nothing was ever stored, the first visitor waits for the refresh.
5. Optional: load DB-IP Lite with `php visitor/import.php city <csv>` and `php visitor/import.php asn <csv>`.
6. Put `announcements.json` (see `announcements/announcements.sample.json`) in `data_dir`; check it first with `php announcements/validate.php <file>`.

## Mail

Code mails (backup and admin) go through `fnx_mailer()` in `lib/mail.php`: Resend's API (`ResendMailer`) when `mail.resend_api_key` is set, otherwise PHP's `mail()` (`PhpMailer`).

- **Template:** `lib/mailtemplate.php` writes every mail: `fnx_mail_backup_code($code)` (English and Arabic in one mail, since the request does not say the reader's language), `fnx_mail_admin_code($code)` (English; the admin sign-in mail) and `fnx_mail_check()`, each returning `subject`, `text` and `html`. The text part always goes with the HTML: `Mailer::send()` takes the HTML as an optional fourth argument; `ResendMailer` sends it as Resend's `html`, `PhpMailer` as one `multipart/alternative` mail (text first, both parts base64).
- **The HTML:** tables and inline styles only, at most 600 px wide and readable at 320 px; colours written out from the Fenix brand (`fenix_ui` `brands/fenix.css`), with a dark set for mail programs that read `prefers-color-scheme`; no images, fonts, scripts or tracking, and no address but `https://fnx.tools`. The code is one run of digits, so a copy holds no space; it also opens the inbox preview line. Arabic sits in its own `dir="rtl"` blocks. Every value is escaped.
- **Settings:** `npm run build:server` fills `mail.resend_api_key` from `RESEND_API_KEY` and both `mail_from` values from `MAIL_FROM_ADDRESS` of `fnx-home/.server.env`; both fields are optional. The sender's domain must be verified in Resend; a key with sending access for that domain alone is enough.
- **A failed send:** the backup code request answers `500` with `mail_failed`; the admin code always answers `200` (a stranger must not learn the address), so a broken key shows only as no mail arriving. The owner finds it with `npm run host:check -- mail`. `ResendMailer::failedStep()` gives only a step name: `input` (an address or subject that is refused before any call), `connect`, or `status-<code>`.
- **A live code is kept:** while a code is alive for an address, a request mails nothing, stores nothing and answers `200 ok` with the seconds left on that code; a failed send deletes only the code it stored.
- **Check:** `npm run host:check -- mail` sends the admin a test mail the way the server does and prints that step, never the key or an address. It takes its words, and for Resend its HTML, from `lib/mailtemplate.php` on the host; before that file is uploaded it sends plain text.

## Locking config.php

`config.php` holds the database login, `secret`, the backup key and the Resend key, so it must be mode 600. A re-upload makes a new file with the host's default mode and the host refuses `SITE CHMOD`. When that happens `npm run upload -- api` runs the host check's `lock` action by itself (it sets 600 and checks that the server can still read the file). If that fails it prints a line starting with `!!!`: run `npm run host:check -- lock`.

## Admin page

`https://fnx.tools/api/admin`: a link to Matomo for the usage counts (nothing is counted here), the dollar's 30-day line and the latest prices, and when the prices timer last ran, whether it failed and the error text (last 10 of the 100 kept in `prices_cron_runs`).

- **Sign in, no password:** the form takes the admin email; the answer is the same page for any address, a form for the code. Only `admin.email` gets mail: a 6-digit one-time code, valid 10 minutes, sent after the page has been answered (`fnx_after_response`), so the page is as fast for the admin address as for any other. The code form takes only the code (spaces tolerated); the right one starts a session of `admin.session_hours` (24) and is used up. A wrong or old one shows the form again. The old `/admin/link` and `/admin/enter?t=` links answer 404.
- **Stored hashed:** the code and the session token are kept only as HMACs with `secret` (`admin_codes`, `admin_sessions`); the code is compared in constant time, checked and counted in one locked step. Cookie `fnx_admin`: HttpOnly, Secure, SameSite=Strict, path `/api/admin`. The old `admin_links` table is no longer used and can be dropped by hand.
- **Limits:** 5 code requests per network per 10 minutes, 10 tries per network per 10 minutes, and 25 wrong tries in all per live code over every network. There is no total of requests across callers, and a request while a code is alive stores and mails nothing (no replaced code, no fresh tries): a stranger who types the admin address can neither use up requests nor cancel the code just sent; the 25-try total is the one way a stranger on three or more networks can burn the live code, until it expires after 10 minutes. They can repeat it on each new code, so the lockout can last as long as they keep at it; lockout over more guesses.
- **Page:** server-rendered HTML, no scripts, fonts or outside files; CSP `default-src 'none'` with a nonce for the one style block; dark mode follows the browser. English only.
- **Timer record:** `prices/cron.php` notes every run in `prices_cron_runs`. Failed: the run threw, or it read neither the dollar nor any gold (the error text names the channels). Ok with a note in the error column: some price was not read.
- `.htaccess` serves `admin/index.php` for every `/admin/...` path and refuses `admin/lib.php`.

## Rules this skeleton keeps

- **Caller address:** `behind_cloudflare` (true in the sample) makes `Request::ip()` read `CF-Connecting-IP`, but only when the connecting address lies in Cloudflare's published ranges (`lib/cloudflare.php`, source https://www.cloudflare.com/ips/; refresh the list when Cloudflare changes it). Any other call uses the connecting address; `X-Forwarded-For` is never read. The old `trust_ip_header` setting is gone.
- **No error text in answers:** `fnx_run` sets `display_errors` off first and wraps config loading and request reading in its `try`, so a failure is a bare `500`.

- **Contract:** every answer is JSON with `"version": 1`; errors are `{ version, error }` with `400/401/404/413/429/5xx`; `429` carries `Retry-After`. A wrong method is answered `404` (the contract names no `405`).
- **CORS:** only `https://fnx.tools` (config `origin`). No credentials header; the JSON endpoints set and read no cookies (the admin page sets `fnx_admin`, see "Admin page").
- **No access log of our own:** the code writes none and a failure becomes a bare `500` with no message. The host's own access log stays on for the four sites; it is never joined to a visitor number, and only tool visits are counted from it.
- **Rate limit** (`lib/ratelimit.php`): the caller is stored only as an HMAC of the address with `secret`, in MySQL (`rate_limits`) as a count and an expiry; expired rows are deleted on write. It is never logged. Used by every endpoint except `/prices`. A caller is its IPv4 address or its IPv6 /64 network (`Request::network()`); `/visitor` still shows the whole address.
- **Config:** `Config::load()` reads the `FNX_CONFIG` file, else `fnx-config.php` from above `public_html/`, else `config.php` beside `lib/` (never served); the sample is the only config in the repo.
- **No Composer:** plain PHP and the bundled extensions.
- **Cache-Control** comes from PHP alone: `Response::send` adds `no-store` to an answer that names none, and `.htaccess` adds nothing, so only one header goes out. Answers the web server makes itself (403, 404) carry none.
- `.htaccess` refuses `config.php`, `config.sample.php`, `schema.sql` and `*.part` first with a rewrite rule, and keeps `Require all denied` for the same names as a second lock. It blocks `lib/`, `tests/`, `cron.php`, `import.php`, `validate.php`, `.sql`, `.md` and `.json` from the web.

## Tests

`php tests/run.php [filter]` (no Composer). In a container, from the root of the repo:

```
docker run --rm -v "$PWD/server:/s" -w /s php:8.3-cli php tests/run.php
```

Covered: helpers, CORS and the rate limiter with its expiry and sweep (S1); saved channel samples (good, garbled, an outlier, one channel down), coins, history cut and step, a coin leaving the list, the cron run and `/prices` over a fake store including 503 (S2); a stub database, IPv4 and IPv6 (S3); the address guard and head parsing (S4); the validator and ETag (S5); the report shape, Do Not Track (S6); the whole backup flow over fakes, including encryption and quota (S7). `ResendMailer` runs over a fake answer: the call it makes, each kind of refusal, and addresses or subjects it must not send. Not covered by that run, because they need a real MySQL, network or mail server: `Pdo*Store`, `fnx_curl_fetch`, `fnx_fetch_simple`, `PhpMailer`, `.htaccess`.

`php tests/live/run.php [filter]` covers them. Without `FNX_TEST_DB_DSN`, `FNX_TEST_DB_USER` and `FNX_TEST_DB_PASS` it prints one `SKIPPED` line. The database name must contain "test": its tables are dropped and rebuilt from `schema.sql`. The `http:` tests also need a deployed copy (Apache with `.htaccess` on, mod_rewrite, mod_headers, `memory_limit` 128M, `sendmail_path` writing each mail to a file, the same database, `base_path` `/api`) and `FNX_TEST_HTTP_BASE`, `FNX_TEST_HTTP_CONTAINER` (a Docker container name, used for `docker exec`), `FNX_TEST_MAIL_DIR`. To run them in throwaway containers: a `mysql:8.4` container (database name with "test") and a `php:8.3-apache` image with `pdo_mysql`, `zip`, `mod_rewrite`, `mod_headers`, `AllowOverride All`, `memory_limit=128M` and a `sendmail_path` script that sleeps 2 seconds and then writes each mail to a mounted folder (the admin test checks that the answer does not wait for it); build the server folder with `buildServer()` from `fnx-tools/scripts/lib/server-build.mjs` (a throwaway env file with `DATA_DIR=/var/www/html/api/data` and `ADMIN_EMAIL=admin@example.test`, an output folder of your own), `docker cp` it to `/var/www/html/api` and `chown` it to `www-data`; start the web container with `--add-host stats.fnx.tools:127.0.0.1` so nothing reaches the live Matomo. The `http:` tests run before the schema test, so on an empty database run the file twice. Remove the containers, network, image and folder afterwards. One request each to Telegram and CoinGecko runs only with `FNX_TEST_ALLOW_TELEGRAM=1` and `FNX_TEST_ALLOW_COINGECKO=1`.

## Notes on each endpoint

- **Prices parsing.** Checked against saved real pages (`tests/fixtures/iqborsa.html`, `tests/fixtures/iraqgoldprice.html`). Dollar: the newest post whose first line names the dollar (`سعر الدولار - بغداد`) and its first number inside `dollar_bounds` (`168.450` reads as 168450), or the newest line naming the dollar with such a number. Gold: the newest line holding `21` or `18` with a number inside `gold_bounds`, or for karat 21 a line naming the mithqal with no karat (`سعر بيع المثقال الآن: 885,000 دينار عراقي`); a mithqal line naming any other karat (24, 22, 14, 12, 9, or `عيار` and another number) is never read as 21 or 18; that unlabelled mithqal price is taken as karat 21, and karat 18 stays missing. Each price carries the time of its post (`postedAt` in the answer, `*_at_ms` in `prices_latest`).
- **Gold's `change24h` and `sources`** are those of the 21-karat price (the contract has one for both karats). The graph history is one point per 3 hours for the dollar and each coin; gold has no graph.
- **Two channels that disagree** (more than `outlier_percent` apart) cannot be told apart: the one nearer the last good price wins, or nothing is published on the first run.
- **A price not read yet is left out of the answer:** no `dollar` object without the dollar, no `gold` object without gold (and no `k21` or `k18` key for a karat never read). `/prices` answers `503` only while no price at all (dollar, gold or coins) was ever read. A price read earlier keeps its last value. A run that reads the dollar or gold is recorded ok; its note names only prices held from an earlier run that this run missed. The app's prices card still rejects an answer without `dollar` or `gold` (`app/src/platform/server/endpoints.ts`, `isPrices`).
- **`coinSource`** is fixed to CoinGecko's address; the coin graph is filled from CoinGecko's 30-day chart once per new coin, then by our own points.
- **Visitor:** the credit text is `IP geolocation by DB-IP (db-ip.com), licensed CC-BY-4.0`. The headers shown are a fixed list (`User-Agent`, `Accept`, `Accept-Language`, `Accept-Encoding`, `DNT`, `Sec-GPC`, `Sec-CH-UA*`). The place and provider are left out when the tables are empty.
- **Page info:** ports other than 80 and 443, non-ASCII host names (send them as punycode) and names without a dot are refused as `400`. It resolves the name, requires every address to be public, and pins the fetch to one checked address (redirects are re-checked, at most 3). A non-HTML page answers with `url` only. Reads at most 256 KB, stopping at `</head>`.
- **Announcements:** the file is checked on every call; a missing file is an empty list, a wrong file is `500`, not a half answer. `endDate` is left to the app to hide.
- **Usage:** the body is exactly `{version:1, visitor, events}`: a 16-character hexadecimal visitor, 1 to 10 events. A tool name must be in `usage.allowed_tools`, a widget name in `usage.allowed_widgets` or `outside`, a language in `usage.allowed_languages`; any other key or value is `400` and nothing is sent. The events go to Matomo (`matomo.url`, `matomo.site_id`) as one bulk request with a 2-second timeout and a fixed page address; the visitor's address, user agent and language header are never read. Matomo down, or no `matomo.url`, still answers `ok`; nothing is stored here. A network may send `usage.limit` (1500) calls per `usage.window` (600 s); `/visitor` and `/announcements` have `visitor.limit` and `announcements.limit` (600 each) the same way. Do Not Track and Global Privacy Control change nothing.
- **Backup:** an account is an HMAC of the email; the email is used only to send the code and is not stored. A code lasts 10 minutes and is limited to 3 requests per email and 5 per network per 10 minutes. Tries are counted twice: 5 per network and email (the rate limiter, `backup-try`), so a stranger who knows an email can use up only their own 5, and 25 per code over all networks together (the `attempts` column, one locked step in MySQL). A code asked for while the earlier one is alive keeps the tries already used, in both counts; with all 25 used the earlier code stays and the answer is `200` with the seconds left on it and no mail, until it expires. A stranger can repeat using up the 25 tries on every new code, so the owner of the email can be locked out for as long as that goes on; lockout over more guesses. The address must be plain `local@domain` (no quoted name, comment or list). Sessions last `session_days` (30), the token is stored hashed. Snapshots are encrypted with libsodium `secretbox` under a key derived per account from `backup.key` and stored as files in `data_dir/backup/`. The stored body is `{ "version": 1, "snapshot": ... }` and comes back byte for byte. Losing `backup.key` loses every snapshot. A snapshot is held in memory while encrypted. A body that fits 8 times in `memory_limit` is decoded and checked in full; a bigger one is checked only for its `{ version: 1, snapshot: {...} }` wrapper (and as JSON where PHP has `json_validate`, 8.3 and newer) and needs 3 times its size. Over that the upload is refused with `413` before the body is read into a structure; a 25 MB body works at 128M. An upload is refused with `401` before its body is read when it carries no live session, and the quota check and the write are one locked step (`addSnapshotWithinQuota`, a row lock on the account). Two requests for one email at the same moment can both pass the check: the second is told `ok` for the first one's code, and if that mail fails the code is deleted, so the person asks again. Code emails are capped at `backup.codes_per_hour` (100) an hour across addresses with no account, and addresses that already have an account have their own allowance of the same size (so strangers cannot block them; the answer's body is the same either way, but while the shared allowance is used up only an address without an account gets `429`), one network may open `backup.new_accounts_per_day` (5) new accounts a day and one network may ask for 10 code mails an hour; the whole server opens at most 200 accounts a day. Nothing deletes accounts or snapshots. The code mail goes through the mail settings above.
