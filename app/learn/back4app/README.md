# back4app: what is confirmed, and what nobody has yet seen on a live account

Checked against Back4App's own pages on 2026-12-25: the free-plan figures (25,000 requests, 250 MB data, 1 GB transfer, 1 GB files, no card) match https://www.back4app.com/pricing/backend-as-a-service; "Sign up", "Launch Your New App", "App Settings" then "Security & Keys", the Security tab with its gear and Simple/Advanced slider, and "Add a row" match the docs. Back4App warns against the REST API key in client apps, so the page no longer calls the keys public: it says anyone can read them and the class permissions protect the data.

Confirmed on 2026-12-23 with curl: `https://parseapi.back4app.com` resolves, and its answer to the browser's preflight for `Origin: null` with the headers `X-Parse-Application-Id` and `X-Parse-REST-API-Key` is 204 with `access-control-allow-origin: null` and both headers allowed. Back4App's own documentation and pricing page could not be read with curl (404 and a page without figures), so no label or figure below is confirmed.

To confirm on a live account:

1. The full read of a real class from the sealed frame with the two keys (only the preflight was seen); remove the note near the top of the page if it works.
2. Labels: "Sign up", "Launch Your New App" and the backend app option, "Database Browser", the button that makes a class, column type "String", "Security" tab, gear icon, Simple/Advanced slider, "Find" and "Get" on the public row, "Add a row", "App Settings", "Security & Keys", "Application ID", "REST API key".
3. That "Add a row" works on a class with only the four String columns.
4. The free-plan figures in the intro (25,000 requests, 250 MB data, 1 GB transfer, 1 GB files, no card): recheck on the day of publishing.
