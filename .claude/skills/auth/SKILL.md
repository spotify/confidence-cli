---
name: auth
description: OAuth2 PKCE authentication flow with Confidence via Auth0
version: '0.4'
---

# Authentication Skill

Handles OAuth2 PKCE authentication with Confidence via Auth0.

## Flow

1. **Check existing credentials** — Look for persisted token at `$CONFIDENCE_CONFIG_DIR/credentials.json`. Validate JWT expiry; refresh if expired.
2. **Prompt user** — If valid token exists, offer to reuse or re-authenticate. If no token, ask whether to create a new account or sign in.
3. **Browser-based OAuth2 PKCE** — Start local HTTP server on port 8084, open browser to Auth0 authorize endpoint, wait for callback with authorization code.
   - **Remote machines (SSH, containers):** a browser on another machine can't reach this machine's localhost. `canOpenBrowser()` (core `system/browser.ts`) detects that (SSH, Codespaces, dev containers, `/.dockerenv`, Linux without a display; WSL counts as local), and then no browser is opened. The URL is always printed. `startAuthentication()` returns a session whose `paste(text)` accepts the `localhost:8084/callback?code=...` address (or bare code) the user pastes from the browser's "can't connect" page, parsed by `parseAuthCallback`; the callback server keeps listening, and whichever arrives first wins. Every login times out after 10 minutes. `confidence login` always reads a paste and takes `--no-browser`; auto-login on other commands reads one when stdin is a terminal; the wizard shows a paste prompt.
   - **Two-step login (agents, unstable SSH):** `confidence login --no-wait` calls `beginLogin()`, which saves the PKCE verifier to `pending-login.json` next to the credentials (mode 0600) and prints the URL; no process keeps running. `confidence login --code '<callback address>'` calls `finishLogin()`, which exchanges the code within 10 minutes and persists the tokens. A refused code keeps the login waiting; an Auth0 error on the callback discards it. No Auth0 changes: it uses the login client and the same redirect URI.
4. **Token exchange** — Exchange authorization code + PKCE verifier for access token and refresh token.
5. **Persist tokens** — Write credentials to the config directory.
6. **Extract region** — Decode JWT payload, read `https://confidence.dev/region` claim (EU or US) to determine regional API endpoints.

## Auth0 Configuration

| Parameter          | Value                                                                                                                                             |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Domain             | `auth.confidence.dev`                                                                                                                             |
| Audience           | `https://confidence.dev/`                                                                                                                         |
| Scope              | `openid profile email offline_access`                                                                                                             |
| Client ID (signup) | `82qMvwZvqd3t3S0gRDvs8R53TehQXSJY`                                                                                                                |
| Client ID (login)  | `2fG3H4RhlAbIZm9Rfn32zTaILH7w1X4w` (the web app's client, until the dedicated native CLI client exists; `CONFIDENCE_AUTH_CLIENT_ID` overrides it) |
| Callback port      | `8084`                                                                                                                                            |
| Callback path      | `/callback`                                                                                                                                       |

## Constraints

- **Never expose tokens, org IDs, JWT claims, or auth internals** to the user.
- **Port 8084** is fixed — if it's taken, the auth server fails to start with an error.
- **Token validation** must check JWT expiry before each API call. Refresh if expired; if that fails, ask the user to run `confidence login`.
- **Regional endpoints** are derived from the JWT region claim: `{service}.{eu|us}.confidence.dev` .
- **PKCE is required** — use S256 code challenge method with crypto-random verifier.
- All auth errors must be presented as plain-English messages, never raw API errors.

## Implementation

The auth flow is implemented in `packages/core/src/auth/authenticate/` using Node.js built-ins:

- `node:crypto` for PKCE code verifier/challenge generation
- `node:http` for local callback server
- `execFile` for opening the browser (platform-aware)
- `fetch` for token exchange with Auth0
- JWT payload decoded manually (base64url) — no external JWT library needed

## Token Persistence

Tokens are stored in the Confidence config directory (`$CONFIDENCE_CONFIG_DIR` or `~/.config/confidence/`):

| File               | Content                                                                                                                                                |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `credentials.json` | JWT access token, refresh token, organization, and the client ID that issued them (refreshes use it; files without one came from the web app's client) |

The `CONFIDENCE_TOKEN` env var overrides persisted tokens when present. Only login tokens are persisted.

## Sign-up

Matches self-serve sign-up in the web app (`konfidens-standalone-web-app`, `components/SignUp`) and the `onboard-confidence` skill:

1. **Country check:** `GET /v1/country:validate` runs before the browser opens. If the check itself fails, sign-up continues.
2. **Browser sign-up** with the signup client (`screen_hint=signup`, `prompt=login`, no organization). The token has no `org_id` and can't be refreshed into one, so it's never persisted.
3. **Verified email:** `email_verified` from `/userinfo` must be true before creating. Unverified email is an Auth0 state; `POST /v1/accounts` never reports it.
4. **Create the workspace:** `POST /v1/accounts` is sent once, with the display name, region, an optional admin email and both auth connections. The backend generates the login ID from the admin email, retries ID conflicts itself, and rejects `allowedLoginEmailDomains` for self-serve sign-up. So the client sends no `loginId` and reads it from the response. Failures map from the `google.rpc.ErrorInfo` reason (`ACCOUNT_ALREADY_EXISTS`, `ACCOUNT_UNDER_REVIEW`). The free-email 400 has no reason, so it's matched on "work email" in the message. The user retries; the client never does.
5. **Log in** with the login client and `organization=<loginId from the response>`. Auth0 completes silently from the step-2 session; this token is persisted.

The workspace name follows the web app's rule: 3-21 ASCII characters, starting with a letter and ending with a letter or digit.

- **CLI:** `confidence signup` runs every step. In a terminal it asks for the name and region and waits for email verification; without one, `--display-name` and `--region` are required.
- **Wizard:** Authenticate runs steps 1-2 and keeps the sign-up token in `session.signupToken`, never in `authState`. The `CreateWorkspace` screen runs steps 3-5. It isn't in the task list; the sign-up step stays active until it finishes. The chosen flow is stored as `authState.mode`, and per-mode copy lives in `ui/lib/auth-copy.ts`.
- **Telemetry:** CLI emits `signup.result` (`completed` / `failed` / `aborted`). The wizard keeps login's `authenticate.*` steps and adds `authenticate.signup.*` and `create-workspace.*`; Esc on the browser wait emits `aborted`. Events carry no user or org ID.
- **Not yet:** joinable workspaces (`GET /v1/accounts:queryJoinableWorkspaces`). For now, `ACCOUNT_ALREADY_EXISTS` points the user to `confidence login`.

## Remembered Workspace

On interactive **login** (never signup), the remembered organization is passed as the `organization` parameter to the Auth0 authorize endpoint so the workspace prompt is skipped. The `CONFIDENCE_ORGANIZATION` env var overrides the remembered value. If Auth0 returns an error on the callback while an organization was passed, the flow retries once without the `organization` parameter instead of failing.
