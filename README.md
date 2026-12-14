# pi-aggregator

One web app (phone-friendly) for every [pi](https://pi.dev) agent you and your teammates run,
on any machine. A pi extension connects out to the aggregator server; you log in with OIDC.

Design, milestones and code style: [PLAN.md](PLAN.md).

## Preview

### Sessions

<table>
  <tr><th>Desktop</th><th>Mobile</th></tr>
  <tr>
    <td><img src="docs/images/sessions-desktop.png" alt="Session list on desktop" width="600"></td>
    <td><img src="docs/images/sessions-mobile.png" alt="Session list on a phone" width="170"></td>
  </tr>
</table>

### Session

<table>
  <tr><th>Desktop</th><th>Mobile</th></tr>
  <tr>
    <td><img src="docs/images/session-desktop.png" alt="A session on desktop" width="600"></td>
    <td><img src="docs/images/session-mobile.png" alt="A session on a phone" width="170"></td>
  </tr>
</table>

### Hosts

<img src="docs/images/hosts-desktop.png" alt="Connected machines on desktop" width="600">

## Run (development)

Requirements: `mise install` (dotnet 10, node 26, pnpm 12).

```sh
pnpm install

# server on :5400
cd src/Aggregator.Api
export AGG_MASTER_KEY=$(openssl rand -base64 32)   # keep it! it decrypts every transcript
export ENABLE_AUTH_PASSWORD=1 AUTH_USERNAME=admin AUTH_PASSWORD=...   # see "Login"; or AGG_DEV_LOGIN=1
dotnet run

# web on :3400 (proxies /api and /ws to :5400)
cd packages/frontend && pnpm dev
```

## Login

Turn on one or both; the login page shows what is enabled.

- **Username and password** (`ENABLE_AUTH_PASSWORD=1`). `AUTH_USERNAME` and `AUTH_PASSWORD`
  give the admin account, created or updated at every start (its password changes only there).
  There is no sign-up: admins add members (username and a first password) and reset passwords
  on the admin page. Users change their own password in settings. From the server's shell:

  ```sh
  dotnet run --project src/Aggregator.Api -- user set-password alice          # development
  docker compose exec backend dotnet Aggregator.Api.dll user set-password alice   # compose
  ```

- **OAuth / OIDC** (`ENABLE_AUTH_OAUTH=1`) with `AUTH_AUTHORITY` (the issuer URL),
  `OAUTH_CLIENT_ID` and `OAUTH_CLIENT_SECRET`: a confidential client with redirect URI `<origin>/api/auth/callback`
  (`http://localhost:3400/api/auth/callback` for dev). When OAuth is the only method, the app goes
  straight to the provider. With `OAUTH_ROLE_CLAIM` (e.g. `roles` or `groups`), the role is
  read from that claim at every login: `admin` in it makes an admin, anything else a member.

Share a machine with a teammate by their email (OIDC) or username (password).

### Roles and the admin page

Users are `admin` or `member`. Admins get **settings → admin**: the member list (role, set
password, disable/enable), adding password members, and the server-wide transcript retention.
Who is admin: the `AUTH_USERNAME` account; with `OAUTH_ROLE_CLAIM`, whoever the claim says;
otherwise admins assign roles there. If there is no admin at all, the next user to log in becomes
one. Disabling keeps the account's data, but logs them out, cuts their live streams and
disconnects their machines. Admins can't demote or disable themselves.

## Connect a machine

On each machine that runs pi (needs pi ≥ 1.4 and Node ≥ 22):

```sh
git clone <this repo> ~/pi-aggregator && cd ~/pi-aggregator
pnpm install && pnpm --filter pi-aggregator build
pi install ~/pi-aggregator/packages/plugin
```

Then in pi: `/agg login https://agg.example.com` and enter the code from the web's hosts page.
Every pi you start on that machine now shows up in the web app.

### Headless sessions (optional)

To start, resume and stop sessions from the web (and answer extension dialogs there), keep
the host daemon running on the machine, from the repo clone:

```sh
pnpm --filter pi-aggregator host                 # runs packages/plugin/src/host.ts via tsx
pnpm --filter pi-aggregator host -- --model x/y  # anything after -- is passed to every pi it starts
```

It uses the host token from `/agg login`, so pair the machine first. Without the repo
(e.g. from the npm package), `pi-agg host` / `node dist/host.js host` does the same.

As a systemd user service (`~/.config/systemd/user/pi-agg.service`):

```ini
[Unit]
Description=pi-aggregator host daemon

[Service]
WorkingDirectory=%h/pi-aggregator
ExecStart=/usr/bin/env pnpm --filter pi-aggregator host
Restart=on-failure
# pi, node and pnpm must be on PATH, or set PI_AGG_PI_BIN=/path/to/pi
Environment=PATH=%h/.pi/agent/bin:%h/.local/bin:/usr/local/bin:/usr/bin

[Install]
WantedBy=default.target
```

`systemctl --user enable --now pi-agg`. Sessions it started stop when it stops.

## Tests

```sh
dotnet test --solution Aggregator.slnx
pnpm -r test
dotnet build Aggregator.slnx && node packages/plugin/test/e2e/run.ts   # real pi + fake LLM
AGG_E2E_DIST=1 node packages/plugin/test/e2e/run.ts                     # same, against the bundle
```

### Theme (fonts, colors)

The web container serves `./theme/custom.css` (gitignored), loaded after the app's own styles:

```sh
cp theme/custom.css.example theme/custom.css   # then edit: @import a web font, set --font-main, colors
```

Changes apply on reload, with no rebuild. Point `AGG_THEME_DIR` at another directory to keep the
theme outside the repo. Without docker, put the file at `src/Aggregator.Api/wwwroot/theme/custom.css`.

## Environment

| Variable | Default | |
|---|---|---|
| `AGG_MASTER_KEY` | — (required) | 32 bytes base64; wraps every user's data key |
| `AGG_DB_DIR` | `../../db` | `root.db`, `users/*.db`, `artifacts/` |
| `ENABLE_AUTH_PASSWORD` | — | `1` turns on username and password login |
| `AUTH_USERNAME`, `AUTH_PASSWORD` | — | admin account, synced at every start (needs `ENABLE_AUTH_PASSWORD`) |
| `ENABLE_AUTH_OAUTH` | — | `1` turns on OAuth (OIDC) login; needs the three below |
| `AUTH_AUTHORITY` | — | OIDC issuer URL |
| `OAUTH_CLIENT_ID`, `OAUTH_CLIENT_SECRET` | — | OAuth client |
| `OAUTH_ROLE_CLAIM` | — | claim that sets the role at login (`admin` in it = admin); unset: roles are set on the admin page |
| `BASE_URL` | from the request | public origin, e.g. `https://agg.example.com` (no path): the OIDC redirect URI and the URL in the pairing instructions |
| `AGG_THEME_DIR` | `./theme` | compose only: directory with `custom.css`, mounted into `web` |
| `AGG_TRUSTED_PROXIES` | — | comma-separated CIDRs whose `X-Forwarded-*` headers are trusted (loopback always is) |
| `AGG_DEV_LOGIN` | — | `1` enables `/api/auth/dev-login` (Development only) |
| `AGG_VAPID_SUBJECT` | `mailto:admin@localhost` | contact for Web Push services; set a real `mailto:` |

## Production (docker compose)

```sh
cp .env.example .env      # fill in AGG_MASTER_KEY and a login method
docker compose up -d --build
```

Two services:
- `web` (`packages/frontend/Dockerfile`): the built SPA on Caddy; forwards `/api` and `/ws`
  to `backend` so browsers see one origin. The only published port: `127.0.0.1:5400`.
- `backend` (`src/Aggregator.Api/Dockerfile`): the API, not reachable from outside.

Put TLS in front of `web`, e.g. caddy on the host:

```
agg.example.com {
  reverse_proxy 127.0.0.1:5400
}
```

Everything persistent (sqlite dbs, encrypted artifacts, login cookie keys) is in the `data`
volume. Back it up together with `AGG_MASTER_KEY`; neither is useful without the other.
`X-Forwarded-*` headers from your TLS proxy pass through `web` (it trusts private ranges)
to `backend`, which trusts the compose network (`AGG_SUBNET`, default `10.240.88.0/24`).

Without docker: `pnpm -r build` writes the SPA into `src/Aggregator.Api/wwwroot`, then
`dotnet publish src/Aggregator.Api -c Release`; set `AGG_TRUSTED_PROXIES` if the proxy isn't on loopback.
