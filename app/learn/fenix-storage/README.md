# fenix-storage: what is confirmed, and what nobody has yet seen on a live account

Confirmed on 2026-12-23: `https://data.fnx.tools/` answers with a web page (200). Nothing else about a Space has been seen.

To confirm with a real Space:

1. The issue form "Ask for Fenix storage" (`.github/ISSUE_TEMPLATE/ask-storage.yml` in the store repository) opens from the link in step `ask-space` once the store is public, and its two boxes and three fields look as the step says.
2. That Fenix's answer in the issue carries the Space address and how the author gets the editor login and the read key, and that no key or password is in it.
3. That the editor login can open the Space and see the list `exams` with the four fields, and add rows.
4. That `?api_key=<key>` on the read address returns the rows in a signed-out tab, and the shape (a list, or an object with `items`).
5. That the Space answers the preflight for `Origin: null` with the `api-key` header (`Access-Control-Allow-Origin: *`), measured in the real sealed frame.
6. The 200-exam limit (from the widget's code) and the page's wording of it.
