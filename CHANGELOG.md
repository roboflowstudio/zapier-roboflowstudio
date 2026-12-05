# Changelog

## Unreleased

- Loop guard, always on: New Order, Updated Order, New Ticket, Updated Ticket and New Reply Sent never start from what their own connection made (Platform API and Handled By = the connection's key name; for updates only when that key changed the status; replies sent by that key). The key name is saved when a Zap is turned on; Zaps turned on earlier look it up.

## 0.0.0 — 2026-12-05

First private version on Zapier (only the owner can use it). Zapier needs an app's first version to be 0.0.0, and each later version needs the one before it; 1.0.0 is kept for the public release.

- Project set up: app definition, lint, unit tests, Zapier validation in CI, logo. Not on Zapier yet.
- Sign-in with a RoboFlow API key: checked with `GET /v1/me`, the connection is named after the RoboFlow project, and errors show RoboFlow's own message (a revoked key asks the user to reconnect; the rate limit waits as long as RoboFlow asks). The key is sent only to RoboFlow's API.
- 12 instant triggers, one per RoboFlow event (orders, tickets, messages, chat hand-offs, bot alerts, comments, credits). Turning a Zap on adds a RoboFlow webhook marked as made by Zapier, turning it off removes it. Every call is checked against the webhook's signing secret and refused if unsigned, changed or older than five minutes. Testing a trigger loads the project's latest real event of that type, else a made-up one, and order and ticket fields carry the project's own column names.
- 8 actions: Send Message, Take Over Chat, Hand Back Chat, Create Order, Update Order, Create Ticket, Update Ticket, Create or Update Sheet Rows. Order, ticket and sheet fields come from the project's own columns (required flags, status and select options); columns RoboFlow fills itself are left out. Sheet rows accept Zapier line items, up to 500 per step, saved all or nothing; row problems are shown by row number. Empty mapped values are left out so they never clear data.
- 3 searches: Find Order, Find Ticket (by number) and Find Chat (by ID), plus Find or Create Order and Find or Create Ticket. Something that is not there is "nothing found", not an error; other problems show RoboFlow's message. Found orders and tickets carry the project's column names.
- Repeat protection: an optional **Run Once Per** field on Send Message, Create Order and Create Ticket. Mapped to the trigger's Event ID, a replayed step gets RoboFlow's first answer back instead of a second message, order or ticket (RoboFlow's `Idempotency-Key`, 24 hours).
- Whole-app checks: every trigger, action and search has a label, description and sample, and every sample value has an output label. CI now fails when test coverage drops below the set minimums.
