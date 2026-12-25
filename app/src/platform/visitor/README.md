# visitor

What the browser tells about itself, worked out on the device and sent nowhere (plan C4). The IP and place come from our server's `visitor` endpoint, through `platform/server`.

- `browserFacts.ts`: `browserFactsOf(env)` turns a user agent, language, screen and time zone into the browser, system and screen facts; `readBrowserFacts(size)` reads them from the page. A name it does not recognise is left empty. Used by the What the internet sees card.
- Test: `browserFacts.test.ts`.
