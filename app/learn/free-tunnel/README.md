# free-tunnel: what is confirmed, and what nobody has yet seen on a live account

Checked against tailscale.com/kb/1223 and kb/1311 on 2026-12-25: version 1.38.3, the Personal plan, ports 443, 8443 and 10000, the 10-minute DNS wait, `--bg` resuming after a reboot, `tailscale funnel status` and the approval prompt match. The command prints "Available on the internet:" and the address; the page now quotes that. Sharing a port works on every macOS and Windows variant (only sharing files needs more), so the install step needs no warning.

Confirmed on 2026-12-23 against Tailscale's documentation (tailscale.com/kb/1223/funnel and tailscale.com/kb/1311/tailscale-funnel): version 1.38.3 or later, MagicDNS and HTTPS certificates and the `funnel` node attribute are required, Funnel listens only on ports 443, 8443 and 10000 over TLS, its bandwidth limit is not configurable, public DNS can take up to 10 minutes, Let's Encrypt limits apply, `--bg` runs it in the background, and `tailscale funnel status` exists. The pricing page and Docker's and PocketBase's pages were reachable.

To confirm on a live account:

1. The web approval prompt on the first run and where MagicDNS and HTTPS certificates are switched on.
2. The real output of `tailscale funnel --bg localhost:8090`: a line saying Funnel is on with the address `https://<machine>.<tailnet>.ts.net`.
3. That the address answers from a private window after the DNS wait, and whether Funnel adds a warning page.
4. CORS through Funnel (PocketBase answers `Access-Control-Allow-Origin: *`; only Funnel's effect is open).
5. The PocketBase admin screen: collection type "Base", the field types, the five rules and the lock icon.
6. That an edited `widget.js` (placeholder address replaced) is accepted by "Add from file" and passes the test page.
