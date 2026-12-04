# Changelog

## Unreleased

- Project set up: app definition, lint, unit tests, Zapier validation in CI, logo. Not on Zapier yet.
- Sign-in with a RoboFlow API key: checked with `GET /v1/me`, the connection is named after the RoboFlow project, and errors show RoboFlow's own message (a revoked key asks the user to reconnect; the rate limit waits as long as RoboFlow asks). The key is sent only to RoboFlow's API.
- 12 instant triggers, one per RoboFlow event (orders, tickets, messages, chat hand-offs, bot alerts, comments, credits). Turning a Zap on adds a RoboFlow webhook marked as made by Zapier, turning it off removes it. Every call is checked against the webhook's signing secret and refused if unsigned, changed or older than five minutes. Testing a trigger loads the project's latest real event of that type, else a made-up one, and order and ticket fields carry the project's own column names.
