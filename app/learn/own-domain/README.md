# own-domain: what is confirmed, and what nobody has yet seen on a live account

Checked against Cloudflare's, Docker's and PocketBase's pages on 2026-12-25: the dashboard path (Domains, Onboard a domain, Networking, Tunnels, Routes, Published application), port 7844, the Free plan, PocketBase 0.40.6 and its rules, and the Docker requirements match. Corrected: a .com costs from about $12 a year (the wholesale price is $10.97 since 2026-11-01), and the tunnel command now carries `--no-autoupdate` as Cloudflare's own Docker command does.

Confirmed on 2026-12-23 against the providers' documentation: Cloudflare (developers.cloudflare.com/dns/zone-setups/full-setup/setup/ and .../cloudflare-one/networks/connectors/cloudflare-tunnel/get-started/create-remote-tunnel/): "Domains", "Onboard a domain", "Continue", "Networking" then "Tunnels", "Create a tunnel", "Create Tunnel", the choice of operating system with the install command, "Continue", "Routes", "Add route", "Published application", subdomain and "Domain", "Service URL", port 7844 outgoing, and a tunnel listed as "Healthy". Docker's install pages, PocketBase's "Going to production" page, Cloudflare's Zero Trust plans page and PocketBase v0.40.6 (latest release on GitHub) were reachable.

To confirm on a live account:

1. Cloudflare's own screens: "Overview", "Active", "Pending Nameserver Update", the word "connected" on the tunnel screen (the documentation says "Healthy" in the list), and Arabic labels where its Arabic screen exists.
2. Whether the tunnel screen offers Docker, and the token after `--token`; that a tunnel container on `fnx-net` reaches `http://pocketbase:8080`.
3. Whether Cloudflare asks for a card on the Zero Trust Free plan.
4. The PocketBase admin screen: collection type "Base", the field types, the five rules and the lock icon.
5. The domain price of about $10 a year.
6. CORS through the tunnel (PocketBase answers `Access-Control-Allow-Origin: *`; only Cloudflare's effect is open).
7. That an edited `widget.js` (placeholder address replaced) is accepted by "Add from file" and passes the test page.
8. `nslookup -type=ns example.com 1.1.1.1` on Windows.
