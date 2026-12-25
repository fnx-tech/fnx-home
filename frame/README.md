# frame

The files for the folder `widgets/` of https://fnx.tools on the shared hosting (sent with `npm run upload -- widgets`): plain file hosting for the store, nothing is framed from here.
The page of each sealed frame is built by the homepage (`app/src/platform/widgets/frameDocument.ts`), not served from this folder.

## Parts

- `react-19.3.js`: the shared React file a widget with `"react": true` gets in its frame (built by `app/scripts/build-shared-react.mjs`); the homepage downloads it, checks it against `sharedReact.sha256` in `rules.json` and writes it into the frame's page.
- `.htaccess`: works in the subfolder; sets the content types and `X-Content-Type-Options: nosniff`; caches `store.json` for 5 minutes and a version's file for a year (a version never changes once published); never serves the upload tool's `.fnx-upload.json`.

## No cross-origin answers

The homepage downloads `store.json`, the widget files, `react-19.3.js` and the icons itself, from its own address, and hands the text to the sealed frame (origin `null`). Same-origin reading needs no `Access-Control-Allow-Origin`, so none is sent. Add one only if a page on another address has to read these files from a script.

## On nginx

Apache reads `.htaccess`; nginx does not. The same answers in the `location /widgets/` block of the `fnx.tools` server:

    location /widgets/ {
        add_header X-Content-Type-Options "nosniff" always;
        autoindex off;
    }
    location = /widgets/store.json {
        add_header Cache-Control "public, max-age=300, must-revalidate" always;
        add_header X-Content-Type-Options "nosniff" always;
    }
    location = /widgets/.fnx-upload.json { return 404; }

An `add_header` inside a `location` replaces the ones above it, which is why the lines repeat.
