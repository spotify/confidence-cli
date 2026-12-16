---
name: auth
description: Hosted device authorization and session refresh for Confidence CLI and Quickstart
version: '0.5'
---

# Authentication

Use `packages/core/src/auth/authenticate/` for all sign-in and refresh operations. The CLI never listens for a browser callback. Auth0 handles device approval and workspace selection. CLI and Quickstart signup check email verification and creates the workspace via the onboarding API.

## Interactive sign-in and signup

- `confidence login`, `confidence signup`, implicit command prompts, and Quickstart use `authenticateWithDevice`. Signup first runs `identifyWithDevice`, which returns an unsaved token without a workspace for creating one. Show `verificationUriComplete` and `userCode`. Never display or log the private `deviceCode`, credentials, or JWT claims.
- `beginDeviceLogin` posts to `/oauth/device/code` and saves pending state in the selected profile. `--no-wait --json` returns the verification details and the profile-aware continuation command. `--no-browser` suppresses automatic browser launch.
- `finishDeviceLogin` polls `/oauth/token` until approved, denied, cancelled, or expired. `--finish --no-wait` checks once. Respect the server's polling interval and slowdown responses. A temporary server failure leaves the session resumable.
- A saved session requires a workspace. Quickstart signup creates it in the `CreateWorkspace` screen, like `confidence signup`. Quickstart's `AuthMode` controls copy and telemetry, not a separate authorization protocol. Keep dry runs offline.
- Write prompts to stderr when stdout carries JSON. Commands that require existing credentials must not start an interactive login silently.

## Credentials and renewal

- Use `readCredentials`, `loadValidToken`, and `refreshAccessToken` with the same profile. `CONFIDENCE_TOKEN` overrides stored access tokens.
- `credentials.json` and `pending-device.json` live under the config directory or `profiles/<name>` within it. A valid access token does not require a refresh token. Derive regional endpoints from the JWT region claim.
- Device approval grants a 24-hour access token only. Ask the user to approve again after expiry. Logout clears local credentials and pending state without revoking an issued access token.
- Existing Auth0 sessions still refresh with their issuing client ID. Do not start a new Auth0 authorization-code exchange in the CLI.

Use MSW for HTTP tests and the hosted device mock in `@spotify-confidence/testing/e2e` for terminal tests. Set `BROWSER=none` in tests that exercise real device authentication.
