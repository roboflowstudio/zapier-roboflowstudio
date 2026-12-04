# Security Policy

## Reporting a problem

Please do not open a public issue for a security problem.

- Use **Report a vulnerability** on this repository's Security tab (GitHub private vulnerability reporting), or
- email business@roboflows.studio.

Include what you found, how to reproduce it and the app version. We answer within a few working days and tell you when a fix is released.

## Supported versions

Only the latest version on Zapier gets security fixes.

## How the app handles secrets

- The RoboFlow API key is stored by Zapier with the user's connection and sent only as `Authorization: Bearer` to `https://roboflows.studio/api/engine/v1`.
- Instant triggers keep their webhook's signing secret with the Zap's subscription and refuse any call whose `x-roboflow-signature` does not match or is older than five minutes.
- The app's only runtime dependency is `zapier-platform-core`.
