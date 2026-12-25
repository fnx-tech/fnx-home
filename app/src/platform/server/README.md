# server

The one client for our own server (plan C2, FT-C4). The contract is `contracts/server.md`; this folder's shape checks and fixtures follow it.

## Use

- `serverClient` (`client.ts`): the app's client. `createServerClient({ base?, fetcher?, timeoutMs?, store?, now? })` builds one over fakes, for tests.
  - `call(endpoint, request?, signal?)` gives `{ ok: true, data }` or `{ ok: false, failure, status? }`. It never throws. `failure` is `timeout`, `network`, `status`, `shape` or `aborted`.
  - `getCached(key, endpoint, maxAge?, request?, signal?)` returns the kept answer while it is younger than `maxAge` (the endpoint's own by default), else fetches. A fetch keeps the answer under `key` with its time (`savedAt`). When a fetch fails it returns the last kept answer with `stale: true` and the `failure`, so a card can say "Updated N minutes ago" (FT-C6). A kept value that is not the endpoint's shape is ignored.
- `ENDPOINTS` (`endpoints.ts`): `prices`, `visitor`, `pageInfo`, `announcements`, `usage` and the `backup*` calls. A request with `keepalive` finishes after the page is left (the usage events). Each names its method, path, version, cache time, shape check and fixture. A card names the endpoints it uses in its `outside` list (FT-C5).
- `SERVER_BASE` (`config.ts`): the one base address, `https://fnx.tools/api` in a built site. In development and tests (`import.meta.env.DEV`) it is empty: the client makes no request and answers from `fixtures/`, because the server answers only `https://fnx.tools` and a test run must not reach it.

## What the client does

- No cookies (`credentials: 'omit'`), no referrer, no identifier. The sign-in token goes in `Authorization` only when a backup call is given one.
- A timeout (8 seconds) that aborts the request.
- Every answer is read through the endpoint's shape check (`shape.ts`, no library); a wrong shape is an error, never data.
- Kept answers go through the device store (FT-T1) under the key the caller gives, at the endpoint's version.

## Fixtures

`fixtures/` holds one fixed answer per endpoint (an IPv6 visitor too), typed from `types.ts`. `server.test.ts` checks that every fixture passes its endpoint's shape check, so a fixture cannot drift from the contract unnoticed.

## Parts

- `types.ts`: the answer shapes. `shape.ts`: the small checks. `endpoints.ts`, `client.ts`, `config.ts`.
- `server.test.ts`: a good answer, a wrong shape, a timeout that keeps the last answer, no credentials sent, fixtures that match the contract.
