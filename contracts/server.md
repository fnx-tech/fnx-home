# Our server: the contract

What the app and `server/` agree on, endpoint by endpoint. The app's client is `app/src/platform/server/` (its shape checks and fixtures follow this file); the server is `server/`, live at `https://fnx.tools/api` (PHP 8.3, MySQL 8.4). A change here changes the client's checks and fixtures in the same commit.

## For every endpoint

- The base address is one constant in the app (`SERVER_BASE`), such as `https://fnx.tools/api`. Unset, the app answers from fixtures and calls nothing.
- Answers are JSON (`Content-Type: application/json`) and carry `"version": 1`. A new shape gets a new version; the client reads only versions it knows and keeps working with the last saved answer otherwise.
- CORS: only `https://fnx.tools` may read an answer. The client sends no cookies (`credentials: 'omit'`), no referrer and no identifier of the visitor or device. Only the backup calls carry a sign-in token (`Authorization: Bearer`).
- Errors are a status code and a JSON body `{ "version": 1, "error": "<short code>" }`: `400` (the request is wrong), `401` (backup: no or old token), `404`, `413` (too big), `429` (too many; `Retry-After` in seconds), `5xx` (the server's fault). The client treats every non-2xx as a failure and keeps the last answer.
- The client gives up after 8 seconds.
- Every limit counts an IPv4 address whole and an IPv6 address as its /64 network (an IPv4 address written inside IPv6 counts as that IPv4).
- The server writes no access log of its own and the JSON endpoints set no cookies (the admin page sets one, `fnx_admin`); the host's access log is on and is never joined to a visitor number. What each endpoint never receives or keeps is listed below.
- Cache time is how long the app reuses a kept answer before asking again; the server also sends `Cache-Control: max-age=<seconds>` (or `no-store`) to match.

## `GET /prices`

- Request: none.
- Answer: `{ version, updatedAt (ISO time), dollar: { iqdPer100, change24h, sources[], postedAt? }, gold: { k21, k18, change24h, sources[], postedAt? }, coins[] (up to 3: id, symbol, name, usd, change24h; no stablecoins), history: { dollar: Point[], coins: { <coin id>: Point[] } } (30 days of { t (ms), v }), coinSource }`. A source is `{ name, url }`. `postedAt` (ISO time) is when the channel post the price came from was posted; absent when unknown. Gold is per mithqal, in Iraqi dinars.
- Cache: 15 minutes.
- Errors: `5xx` when nothing good was ever read; otherwise the last good price is served.
- Never received: anything from the visitor. Never kept: who asked.

## `GET /visitor`

- Request: none. IPv4 and IPv6 each have their own host name, so the page can ask both.
- Answer: `{ version, ip, ipVersion (4 or 6), country? (two letters), city?, provider?, headers: [{ name, value }], credit }`. `headers` is a short fixed list of request headers (User-Agent, Accept-Language and similar), never cookies. `credit` is the text DB-IP Lite requires (CC-BY-4.0).
- Cache: none; `Cache-Control: no-store`.
- Errors: `429` (per network, with a database: 600 calls in 10 minutes).
- Never kept: the IP, the headers, or that the call happened. No log.

## `GET /page-info?url=<address>`

- Request: `url`, an `http` or `https` address a visitor typed into a favorites strip.
- Answer: `{ version, url, title?, icon? }`; `icon` is an `http(s)` address. `title` is the page's `<title>` (or `og:title`); when the asked address is a site's root (path `/` or none, no query) it is the site's own name instead: `og:site_name`, else `application-name`, else, when the title has several parts split at ` - `, ` | `, ` · `, ` — `, ` – ` (en dash) or `: ` and the first has at least 2 characters, the first part of at least 2 characters that is not a generic word (`Home`, `Homepage`, `Welcome`, `Official site`, `الرئيسية`, `الصفحة الرئيسية`, `مرحبا`), else the whole title.
- Cache: 24 hours.
- Errors: `400` (not a public web address: private, local, non-http addresses and host names ending in a dot are refused), `404` (page unreachable), `413` (page too big), `429`.
- Never received: cookies or the visitor's identity. Never kept: the address or the answer beyond its cache; no log. Rate limited by a hashed IP that expires in minutes.

## `GET /announcements`

- Request: none.
- Answer: `{ version, items: [{ id, date ("YYYY-MM-DD"), title: { en, ar?, ... }, body: { en, ar?, ... }, link?, endDate?, pinned? }] }`. English is always there; the app falls back to it.
- Cache: 1 hour; the server sends an `ETag`.
- Errors: `429` (per network, 600 calls in 10 minutes).
- Never received or kept: anything about the visitor.

## `POST /usage`

- Request body: exactly `{ version: 1, visitor, events: [{ event, name?, from? }] }`. `visitor` is 16 lower-case hexadecimal characters made on the device; 1 to 10 events. The app sends each event at once, with a request that survives leaving the page, and drops it silently on a failure. It sends nothing while counting is off (the Settings switch) or no server base is set. Do Not Track and Global Privacy Control change nothing.
- Events: `tool-opened` (`name` a tool id from `usage.allowed_tools`, `from` one of `tools-card`, `tools-dialog`, `search`, `visitor-page`); `widget-added` and `widget-removed` (`name` an id from `usage.allowed_widgets`, or `outside` for a widget added by link or file); `home-opened` (`from` one of `visitor`, `normal`, `extension`, `home`); `language` (`from` a code from `usage.allowed_languages`, sent with `home-opened`); `extension-installed` (nothing else, once per device). Any other event, key or value is `400`.
- Answer: `{ version: 1, ok: true }`, also when Matomo is down or no Matomo address is set.
- Cache: none.
- Errors: `400`, `429` (per network, 1500 calls in 10 minutes).
- Passed on: to Matomo's tracking address (`matomo.url`, `matomo.site_id`) as one bulk request: `idsite`, `rec=1`, `cid` the visitor, `url` fixed `https://fnx.tools/`, `e_c` the event, `e_a` the `from` (`none` when there is none), `e_n` the `name`, `ca=1`, `bots=1`, `send_image=0`; 2-second timeout.
- Never read or kept: the visitor's address, user agent or language header; nothing is stored on our server. The visitor number is never joined to an address, a name, an email or a backup.

## `POST /backup/code`

- Request body: `{ email }`. Sends a 6-digit code to the address. The code is stored hashed and expires in 10 minutes.
- Answer: `{ version: 1, ok: true, expiresInSeconds }`.
- Errors: `400` (also an address with a quoted name, a comment or a list), `429`, `500` with `mail_failed` when the mail could not be sent (the code is then dropped, so a new request makes a fresh one).
- While an earlier code is alive, a request stores and mails nothing: the answer is the same `200` and `expiresInSeconds` is the time left on that code. The earlier code keeps its tries and its expiry.
- Code mails: 3 per email and 5 per network per 10 minutes, 10 per network an hour, and 100 an hour for addresses with no account. Addresses that already have an account have their own 100 an hour. The answer is the same whether or not the address has an account; only when the shared 100 are used up does an address without an account get `429` where one with an account does not.
- The mail goes out through Resend, which receives the address and the message; or through PHP's `mail()` when no Resend key is set.
- Never kept: the email beyond the account it opens; no password exists.

## `POST /backup/session`

- Request body: `{ email, code }`.
- Answer: `{ version: 1, token, expiresAt, quotaBytes, usedBytes }`. The token is private to the device; the app never exports it.
- Tries: 5 per network and email per 10 minutes, so one network cannot use up the tries of an email for the others, and 25 per code over all networks together. A try past either count is `401` like any wrong code.
- Errors: `401` (wrong or old code, or its tries used up), `429` (too many sign-in calls from a network, or the server's 200 new accounts a day reached).

## `GET /backup/snapshots` (token)

- Answer: `{ version: 1, snapshots: [{ id, createdAt, bytes }], usedBytes, quotaBytes }`.
- Cache: none.

## `PUT /backup/snapshots` (token)

- Request body: `{ version: 1, snapshot }`, the file the app's export makes. Encrypted at rest on the server.
- Answer: `{ version: 1, snapshot: { id, createdAt, bytes }, usedBytes }`.
- Errors: `413` when it would go over the quota (25 MB per person; 50 if configured).

## `GET /backup/snapshots/<id>` (token)

- Answer: `{ version: 1, snapshot }`, the stored file, unchanged.
- Errors: `404`.

## `DELETE /backup/snapshots/<id>` (token)

- Answer: `{ version: 1, ok: true }`. The snapshot is gone for good.

## `DELETE /backup/account` (token)

- Answer: `{ version: 1, ok: true }`. Every snapshot and the account are gone for good.

## What nothing here ever does

On the JSON endpoints, sets a cookie, reads one, logs an IP, sends the visitor's data to another service, or asks the visitor's browser to run code from the server.
