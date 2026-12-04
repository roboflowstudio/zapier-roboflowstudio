<p align="center">
  <img src="assets/logo.svg" width="96" height="96" alt="RoboFlow Studio">
</p>

<h1 align="center">RoboFlow Studio for Zapier</h1>

<p align="center">
  <a href="https://github.com/roboflowstudio/zapier-roboflowstudio/actions/workflows/ci.yml"><img src="https://github.com/roboflowstudio/zapier-roboflowstudio/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
</p>

The official [Zapier](https://zapier.com/) app for [RoboFlow Studio](https://roboflows.studio), the AI customer-service platform for WhatsApp, Instagram and Facebook.

> **Status:** in development. The app is not on Zapier yet.

## What it will do

- **Triggers:** start a Zap the moment an order or ticket is created or updated, a customer writes, a reply is sent, a chat is taken over or handed back, a comment arrives or credits run low. RoboFlow calls Zapier with signed webhooks, so Zaps start within seconds; calls without RoboFlow's signature are ignored.
- **Actions:** answer a chat, take it over or hand it back, create and update orders and tickets with your own columns, and add or update up to 500 sheet rows at once (all saved, or none). Empty mapped values never wipe what is already in RoboFlow.
- **Searches:** find an order or ticket by number, or a chat by ID; "find or create" makes the order or ticket only when it is not there yet.
- **Sign-in:** one RoboFlow API key, made in RoboFlow Studio → Integrations → API keys.

Each Zap's trigger counts as one connection on your RoboFlow plan.

## Development

Needs Node.js 22 and the Zapier CLI (`npm install -g zapier-platform-cli`; the command is `zapier-platform`).

```bash
npm install
npm run lint
npm test
npm run validate
```

Tests never call RoboFlow or Zapier. To try the app against a real RoboFlow test project, put that project's key in a local `.env` as `ROBOFLOW_API_KEY` (git-ignored; never commit it) and run:

```bash
npm run test:live
```

API reference: [RoboFlow Studio docs, Public API v1](https://roboflows.studio/docs#api-v1).

## Security

See [SECURITY.md](SECURITY.md). Do not put API keys or customer data in issues.

## License

[MIT](LICENSE)
