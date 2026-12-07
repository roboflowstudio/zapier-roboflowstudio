<p align="center">
  <img src="assets/logo.svg" width="96" height="96" alt="RoboFlow Studio">
</p>

<h1 align="center">RoboFlow Studio for Zapier</h1>

<p align="center">
  <a href="https://github.com/roboflowstudio/zapier-roboflowstudio/actions/workflows/ci.yml"><img src="https://github.com/roboflowstudio/zapier-roboflowstudio/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
</p>

The official [Zapier](https://zapier.com/) app for [RoboFlow Studio](https://roboflows.studio), the AI customer-service platform for WhatsApp, Instagram and Facebook.

## Get started

1. In RoboFlow Studio, open **Integrations → API keys** and create a key.
2. In Zapier, create a Zap, search for **RoboFlow Studio** as the trigger or action app, and paste the key when Zapier asks you to connect. The connection is named after your RoboFlow project.
3. Pick a trigger such as **New Order**, test it, and add the steps you need. Turning the Zap on makes RoboFlow send it events; the connection shows on the Integrations page as "Added by Zapier".

## What it does

- **Triggers:** start a Zap the moment an order or ticket is created or updated, a customer writes, a reply is sent, a chat is taken over or handed back, a comment arrives or credits run low. RoboFlow calls Zapier with signed webhooks, so Zaps start within seconds; calls without RoboFlow's signature are ignored.
- **Actions:** answer a chat, take it over or hand it back, create and update orders and tickets with your own columns, and add or update up to 500 sheet rows at once (all saved, or none). Empty mapped values never wipe what is already in RoboFlow, and **Run Once Per** stops a replayed step from sending a message or making an order twice.
- **Searches:** find an order or ticket by number, or a chat by ID; "find or create" makes the order or ticket only when it is not there yet.
- **Sign-in:** one RoboFlow API key, made in RoboFlow Studio → Integrations → API keys.

Each Zap's trigger counts as one connection on your RoboFlow plan.

## Development

Needs Node.js 22 and the Zapier CLI (`npm install -g zapier-platform-cli`; the command is `zapier-platform`).

```bash
npm install
npm run lint
npm test
npm run test:coverage
npm run validate
```

`test:coverage` is what CI runs: it fails when line, branch or function coverage falls below the minimums in `package.json`. Tests never call RoboFlow or Zapier. To try the app against a real RoboFlow test project, put that project's key in a local `.env` as `ROBOFLOW_API_KEY` (git-ignored; never commit it) and run:

```bash
npm run test:live
```

The live test only reads, or calls with values that match nothing, so it never adds data or messages anyone.

API reference: [RoboFlow Studio docs, Public API v1](https://roboflows.studio/docs#api-v1).

### Notes for Zapier's review

- **D004 (Chat ID has no dropdown):** RoboFlow has no API that lists chats, and a chat ID always comes from a RoboFlow trigger (New Customer Message, New Order and others give **Chat ID**), so the field is mapped, never picked.
- **Loop guard (always on):** a trigger never starts from something its own connection made: an order or ticket it created, a status it changed, or a reply it sent (RoboFlow marks these with Platform API and the key's name). So "New Order → Create Order" cannot start itself again. To start other Zaps from orders a Zap makes, give those Zaps a connection with a different API key.
- **Repeat protection:** Send Message, Create Order and Create Ticket have an optional **Run Once Per** field. Mapping the trigger's Event ID makes RoboFlow answer a replay with the first result instead of acting twice (RoboFlow's `Idempotency-Key`, kept 24 hours).

## Security

See [SECURITY.md](SECURITY.md). Do not put API keys or customer data in issues.

## License

[MIT](LICENSE)
