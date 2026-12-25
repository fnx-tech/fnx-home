# data

What we add to Cockpit (v2.14.2) to run `https://data.fnx.tools`, the storage for widget authors. Cockpit itself is not kept here: download it, put these files in, and upload the folder from `/fenix/fnx-tools` with `FNX_UPLOAD_PARALLEL=1 npm run upload -- data --yes --from <folder>`.

| File | Goes to | What it does |
|---|---|---|
| `.htaccess` | the root of the Cockpit folder | Cockpit's own rules, plus ours: `http` is sent to `https`, and the config, the database, storage scripts and the upload list are refused. |
| `bootstrap.php` | `config/bootstrap.php` | Writes the limits into every new Space's config: 120 requests a minute, 2 MB per file, the allowed file types, no credentials across sites. A Space reads only its own config, so a limit missing there is off. |
| `login.mjs` | run here | `node login.mjs https://data.fnx.tools`: the default `admin`/`admin` is refused and our admin gets in. |
| `grant.mjs` | run here | `node grant.mjs https://data.fnx.tools <space> save`: makes a Space with its list, an editor, a read-only public key, and checks what each can and cannot do. |

The admin's name and password are `DATA_ADMIN_USER` and `DATA_ADMIN_PASS` in `.server.env` (never committed). Cockpit's `config/config.php` holds its secret key and is made once on the host; the upload tool never overwrites `config/`, `storage/` or `.spaces/`.

A row an editor adds is a draft until it is published; the public key reads only published rows.
