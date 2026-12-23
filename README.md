# Haku · Beszel

A Haku extension that shows your servers and containers from your own [Beszel](https://beszel.dev) hub.

![The widgets](docs/widgets-dark.png)

- **Servers** (2×1, 4×2, 4×3, 4×4, 6×3): every server, down first, with its CPU, memory and disk. The 2×1 says "All up", or which one is down.
- **Server** (2×2, 4×2, 4×3): one server. The larger sizes add its uptime and CPU over the last 24 hours.
- **Containers** (4×2 to 4×4): one server's running containers, unhealthy first, then by memory.

Readings above 85% turn amber. **Warn above** changes that on each tile of Servers and Server.

Each server's CPU, memory, disk and temperature are sensors too, with 6 hours, 24 hours and 7 days of history, so Haku's own charts and gauges can show them. A server without a temperature sensor has no temperature.

## Set it up

1. In Beszel, add a user with the **readonly** role and share the servers you want with it. Haku sees only those, and this user can't change anything.
2. Make an API key for that user:
   - **Beszel 0.21**: open `/_/` on your hub as a superuser, then **users**, the user, **Impersonate**. Set how long it lasts, such as 31536000 seconds for a year, and copy the token.
   - **Beszel 0.22** (not released as of December 2026): sign in as that user and use **Settings › API Keys**.
3. In Studio, install the extension from `satorusaka/haku-beszel`, add the integration, and enter the hub's address and the key.

The extension connects only to that address, which is also the only place the key goes. It only reads. Never commit a key to this repository.

A new, renamed or deleted server shows up by itself. Beszel hears from each server once a minute, and Haku reads the hub every 30 seconds.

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
| `release/`, `haku-extension.json` | What Haku installs. Generated: run `npm run build` |

Tested with Beszel 0.21.2.

## Release

Bump `version` in `haku.config.ts` (and a widget's own version if it changed), run `npm run build`, `npm test` and `npm run verify`, commit, then publish a GitHub Release whose tag is `v<version>`.
