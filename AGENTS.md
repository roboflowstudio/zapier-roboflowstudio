# RoboFlow Studio app for Zapier: agent rules

This repository is the official Zapier integration for RoboFlow Studio, built with the Zapier Platform CLI (JavaScript, CommonJS, Node 22). It talks only to RoboFlow's public API v1 (`lib/constants.js`).

## Rules

- **No secrets in the repository.** API keys, Zapier deploy keys and signing secrets live only in the local `.env` (git-ignored) or in Zapier's own storage. Tests use synthetic values, never a real key, phone number, email or customer data.
- **No private addresses.** Call RoboFlow only through `https://roboflows.studio/api/engine/v1`; never a server's own hostname, IP address or port.
- **No commits, pushes or GitHub changes by agents.** Agents edit files and run checks; the owner commits, pushes, creates releases and changes GitHub settings.
- **No Zapier changes without the owner.** `zapier-platform register`, `push`, `promote`, `migrate`, `deprecate`, `env:set` and inviting users change the live Zapier app: the owner runs them or approves each one. Read-only commands (`validate`, `describe`, `versions`, `logs`) are fine.
- The CLI command is `zapier-platform` (not `zapier`). Keep `zapier-platform-core` at the same version as the CLI; it stays the only runtime dependency.
- Every signed RoboFlow delivery is checked over the raw body (`x-roboflow-signature`, `t=<ts>,v1=<HMAC-SHA256>`), and old or unsigned calls are refused.
- Show RoboFlow's own error message to users (its `{ error, message }` answer), not a generic one.
- Before finishing: `npm run lint`, `npm test` and `npm run validate` pass. When the version changes, update `CHANGELOG.md`.

## Layout

| Path | What |
|---|---|
| `index.js` | The app definition Zapier loads |
| `lib/` | Shared code (API address, requests, signature checks) |
| `test/` | Unit tests (`node --test`, mocked HTTP; no real calls) |
| `assets/` | Logo (`logo.svg`, `logo-512.png` for the Zapier listing) |

Zapier docs: https://docs.zapier.com/platform/build-cli/overview
