# Changelog

## Unreleased

- Project set up: app definition, lint, unit tests, Zapier validation in CI, logo. Not on Zapier yet.
- Sign-in with a RoboFlow API key: checked with `GET /v1/me`, the connection is named after the RoboFlow project, and errors show RoboFlow's own message (a revoked key asks the user to reconnect; the rate limit waits as long as RoboFlow asks). The key is sent only to RoboFlow's API.
