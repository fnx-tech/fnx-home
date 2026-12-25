# fnx-home

The fnx.tools homepage: search, cards and the tools, saved on the device and working offline.

What it holds:
- A grid of cards (widgets) the visitor arranges: clock, Time gap, Prayer times, Weather, favorites strips, search, tools, prices, what the internet sees, From Fenix, and an embedded page. Cards can be copied, hidden and given their own surface; the grid's density is adjustable.
- Backgrounds (pictures, videos, day-night scenes), styles, brand colours and dark/light mode.
- English and Arabic, with more languages added as files (`docs/translating.md`).
- Everything is saved on the device; settings export to a file or, optionally, to a cloud copy. Use is counted automatically: how the page and the tools are used, with a random number kept on the device and never a name or an account. It can be turned off in Settings.
- A saved copy (service worker) so the page opens offline, a right-click menu of its own, and a first-visit welcome.
- `server/` (the PHP endpoints at https://fnx.tools/api: prices, page titles, what the internet sees, announcements, usage counting, cloud backup) and `extension/` (the browser extension: new tab and bookmark strips).

Rules: `docs/architecture/fnx-home-rules.md`. Contracts: `contracts/` (cards, our server, the extension).

```
cd app
npm install
npm run dev        # the live page
npm run check      # typecheck, lint, tests
npm run build      # a build, with the saved copy (sw.js)
npm run preview    # serve the build at http://127.0.0.1:7800/
npm run sync:tool-icons   # copy the tools' icons from an fnx-tools clone beside this repo (FNX_TOOLS_DIR overrides; by hand, not part of the build)
```

## Running the dev page

Run `npm install` in `app/` once. Then double-click `dev.cmd` (Windows), or run `./dev.sh` (bash): the live page opens at http://127.0.0.1:7801/ (`FNX_DEV_PORT` changes the port). For the built page, run `npm run build` then `npm run preview` in `app/`. The dev page never calls the live server; cards that need it show sample answers.

## Fenix UI

The interface is built with Fenix UI, which is proprietary. Its source is not in this repo; the app uses its compiled package, kept in `app/vendor/`.

## The other repos

- [fnx-tools](https://github.com/fnx-tech/fnx-tools): the tools and the upload scripts.
- [fnx-home-widgets](https://github.com/fnx-tech/fnx-home-widgets): the widget store and its rules.
- [fnx-home-widget-examples](https://github.com/fnx-tech/fnx-home-widget-examples): one widget built six ways.
- [fnx-home-widget-starter](https://github.com/fnx-tech/fnx-home-widget-starter): the folder to copy for a new widget.

## License

AGPL-3.0. A changed copy that is offered to others, including as a website, must publish its source under the same license.
