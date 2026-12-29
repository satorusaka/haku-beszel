# Haku · Beszel

A Haku extension that shows your servers and containers from your own [Beszel](https://beszel.dev) hub.

![The widgets](docs/widgets-dark.png)

- **Servers** (2×1, 4×2 to 4×8, 6×3 to 6×8): every server, down first, with its CPU, memory and disk. The 2×1 says "All up", or which one is down.
- **Server** (2×2, 4×2, 4×3): one server. The larger sizes add its uptime and CPU over the last 24 hours.
- **Containers** (4×2 to 4×8): one server's running containers. A long list scrolls slowly, with unhealthy ones pinned at the top.

Readings above 85% turn amber. **Warn above** changes that on each tile of Servers and Server.

Each server's CPU, memory, disk and temperature are sensors too, with 6 hours, 24 hours and 7 days of history, so Haku's own charts and gauges can show them. A server without a temperature sensor has no temperature.

Full pages can show whether every server is up, one server's uptime, and how many containers run.

## Set it up

1. **Add a read-only user.** Open `/_/` on your hub, such as `http://192.168.1.20:8090/_/`, and sign in as a superuser. Under **users**, add a user with the **readonly** role. This user can't change anything.
2. **Share your servers with it.** A new user sees no servers until you do one of these:
   - **All servers:** set `SHARE_ALL_SYSTEMS=true` in the hub's environment and restart the hub. Every Beszel user then sees every server.
   - **Only some:** in `/_/`, under **systems**, open each server, add the user to **users**, and save.
3. **Make an API key.**
   - **Beszel 0.21:** in `/_/`, under **users**, open the user and choose **Impersonate**. Set how long the key lasts in seconds, such as 31536000 for a year, and copy the token. Studio's **Create a key in Beszel** link opens a page that 0.21 doesn't have.
   - **Beszel 0.22** (not released as of December 2026): sign in as that user and use **Settings › API Keys**.
4. **Connect it in Studio.** Install the extension from `satorusaka/haku-beszel`, add the integration, and enter the hub's address and the key.

The extension connects only to that address, which is also the only place the key goes. It only reads. Never commit a key to this repository.

A new, renamed or deleted server shows up by itself. Beszel hears from each server once a minute, and Haku reads the hub every 30 seconds.

### If you see "No servers shared with Haku"

Haku is signed in, but the user has no servers. Do step 2. You don't need to reconnect: the servers show up within about a minute.

## Develop

Needs Node 24. `npm install` brings [haku-sdk](https://github.com/satorusaka/Haku/blob/main/docs/sdk/getting-started.md), which has everything else.

| Command | What |
| --- | --- |
| `npm run preview` | The widgets with made-up data, at http://127.0.0.1:5181, following your edits |
| `npm run dev -- --settings settings.json` | The module in Haku's sandbox against your own hub. Git ignores `settings.json`: `{ "address": "192.168.1.20:8090", "apiKey": "…" }` |
| `npm run build` | Rebuilds `release/` and `haku-extension.json` |
| `npm test` | The module in Haku's sandbox against a made-up hub |
| `npm run verify` | Checks the release matches the source, Haku accepts it and every widget fits. Needs Chrome or Chromium |

| Path | What |
| --- | --- |
| `haku.config.ts` | The extension: its version, widgets, settings and what the module may reach |
| `src/module.ts` | The module Haku runs in its sandbox: Beszel's records to reports and history |
| `src/capabilities.ts` | What the module reports to the three widgets |
| `src/servers.ts`, `src/server.ts`, `src/containers.ts` | The widgets; `src/parts.ts` holds what they share |
| `src/complications.ts` | The small readings for full pages |
| `release/`, `haku-extension.json` | What Haku installs. Generated: run `npm run build` |

Tested with Beszel 0.21.2.

## Release

Bump `version` in `haku.config.ts` (and a widget's own version if it changed), run `npm run build`, `npm test` and `npm run verify`, commit, then publish a GitHub Release whose tag is `v<version>`.

The icon is Beszel’s logo from [Dashboard Icons](https://github.com/homarr-labs/dashboard-icons) (Apache License 2.0), resized. It belongs to its owner, who has no part in this extension.
