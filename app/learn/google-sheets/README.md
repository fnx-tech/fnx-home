# google-sheets: what is confirmed, and what nobody has yet seen on a live account

Checked against Google's pages on 2026-12-25: "Extensions" then "Apps Script", "Deploy", "New deployment", "Web app", "Manage deployments", a new version keeping the address, and the redirect to script.googleusercontent.com match developers.google.com/apps-script. Google calls the gear "Enable deployment types"; the page now gives that name too. Google's pages do not describe the labels "Execute as", "Who has access", "Anyone" or the authorisation screens.

Confirmed on 2026-12-23 against Google's documentation (developers.google.com/apps-script/guides/web and .../concepts/deployments): "Deploy" then "New deployment", the gear beside "Select type" then "Web app", "Execute as" and "Who has access" in the deployment configuration, "Deploy", the "Copy" button under the web app address, "Deploy" then "Manage deployments", editing a deployment, and "Archive deployment".

To confirm on a live account:

1. The whole read from the sealed frame: a GET with no custom headers to the `/exec` address, the redirect from `script.google.com` and the final reply from `script.googleusercontent.com` each need `Access-Control-Allow-Origin` for `Origin: null`, and the final host must be exactly `script.googleusercontent.com` (a per-request host would be blocked).
2. The authorisation screens on the first deploy ("not verified" warning, account choice, "Allow") and the title of the box after "Deploy".
3. Labels given in English only: "Extensions", "Apps Script", "Execute as" = "Me", "Anyone", "Version", "New version", and whether Google's Arabic screen shows Arabic labels.
4. The address shows the rows signed out, and a sign-in page when "Who has access" is wrong; the rows stay readable while the sheet itself is not shared.
5. Dates and times typed in "Plain text" columns (Format, Number, Plain text) come out of the script unchanged, and what a date cell comes out as.
6. "Blank spreadsheet" on sheets.google.com.
