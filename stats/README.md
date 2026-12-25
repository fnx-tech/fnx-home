# stats

The two files of ours on https://stats.fnx.tools, where Matomo runs: `.htaccess` keeps Matomo's settings, working files and code from being read over the web, and `403.txt` is what a refused request gets in place of the host's own 403 page, which prints the file's path.

- Send it from fnx-tools: `npm run upload -- stats --from <a folder holding only these two files>`. Matomo's own files are not ours to send or remove; Matomo updates itself from its admin page.
- The homepage never loads anything from there. Events reach it only from `server/usage/`.
- The sign-in is in `.server.env` (`STATS_ADMIN_USER`, `STATS_ADMIN_PASS`).
