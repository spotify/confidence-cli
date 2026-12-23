<p align="center">
  <img src="../../assets/logo.svg" alt="Confidence" width="120" />
</p>

<h1 align="center">Confidence CLI</h1>

<p align="center">
  Manage <a href="https://confidence.spotify.com">Confidence</a> feature flags, events, session recordings, clients, data warehouses, and MCP integrations from the command line.
</p>

<p align="center">
  <a href="https://confidence.spotify.com/docs/introduction"><img alt="Docs" src="https://img.shields.io/badge/docs-confidence.spotify.com-6E56CF"></a>
  <a href="../../LICENSE"><img alt="License" src="https://img.shields.io/badge/license-Apache--2.0-blue"></a>
  <a href="./CHANGELOG.md"><img alt="npm version" src="https://img.shields.io/npm/v/@spotify-confidence/cli?color=informational"></a>
</p>

## Install

```bash
curl -fsSL https://raw.githubusercontent.com/spotify/confidence-cli/main/install.sh | sh
```

Or with npm, which installs the same native binary:

```bash
npm install -g @spotify-confidence/cli
```

The standalone binary runs without Node.js. On Windows, download the zip from [Releases](https://github.com/spotify/confidence-cli/releases) or use npm. The npm launcher uses Node.js on Windows and when install scripts are blocked. The setup wizard checks for Node.js for JavaScript, TypeScript and unrecognized projects.

npm 12 blocks install scripts by default. The CLI still works, but starts through Node.js, which is slower. To run the native binary directly, allow its install script:

```bash
npm install -g --allow-scripts=@spotify-confidence/cli @spotify-confidence/cli
```

To keep that for later updates, run `npm config set allow-scripts=@spotify-confidence/cli --location=user`. If you already allow other packages there, include them in the comma-separated list. Without Node.js, use `install.sh` above.

## Quick Start

```bash
confidence signup          # Create an account and workspace (or `login` if you have one)
confidence login           # Sign in to an existing workspace from any browser
confidence flags setup     # Set up feature flags in your project
confidence events list     # List all event definitions
confidence quickstart      # Launch the interactive setup wizard
```

## Commands

The `setup` commands hand the integration work to your AI coding agent. `flags`, `events` and `recordings setup` first run the setup wizard, which picks the agent and checks your project. `warehouse setup` opens the agent directly with the warehouse setup skill.

### Authentication

| Command             | Description                                      |
| ------------------- | ------------------------------------------------ |
| `confidence login`  | Sign in to a workspace from any browser          |
| `confidence signup` | Create a new Confidence account and workspace    |
| `confidence logout` | Clear stored credentials                         |
| `confidence whoami` | Show current user, org, region, and token expiry |

For agents or remote terminals, run `confidence login --no-wait --json`. Open `data.verificationUriComplete` on your phone or computer, check the code, and approve the request. Run `data.nextCommand` (`confidence login --finish` by default) in the same environment. Use the same `--profile` throughout. No localhost callback or MCP server is required.

`confidence login --no-browser` prints the link and waits without opening a browser. Approval grants access for 24 hours. After expiry, run `confidence login` again. `confidence logout` cancels pending sign-in locally and clears saved credentials. It doesn't revoke an issued access token.

Your agent needs shell access, network access to Confidence, and a configuration directory that persists between commands. After approval, run `confidence whoami --json` with the same profile to confirm the workspace. Quickstart uses the same verification link and code. Existing Auth0 sessions can still refresh.

`confidence signup` waits for two browser approvals. First, confirm your identity and verify your email. Enter your workspace details in the terminal, then select the new workspace in the browser to sign in. Without a terminal, supply the details up front, for example `confidence signup --display-name Acme --region EU`. Only `login` supports `--no-wait` and `--finish`.

With `signup --json`, `data.createdWorkspace` describes the workspace created by Confidence. `data.workspace` and `data.region` describe the session you selected in the browser.

| Option           | Description                                                  |
| ---------------- | ------------------------------------------------------------ |
| `--display-name` | Workspace name, usually your company name                    |
| `--region`       | Where data is stored (`EU` or `US`); can't be changed later  |
| `--admin-email`  | First admin (work email); defaults to the sign-up email      |
| `--website`      | Your company's website; defaults to your work email's domain |
| `--no-browser`   | Print the sign-in links without opening a browser            |
| `--force`        | Replace existing credentials without asking                  |

### Feature Flags

| Command                               | Description                                                   |
| ------------------------------------- | ------------------------------------------------------------- |
| `confidence flags setup`              | Set up feature flags with the wizard and your AI coding agent |
| `confidence flags list`               | List all flags in project                                     |
| `confidence flags get <flag-key>`     | Get flag details (variants, targeting, status)                |
| `confidence flags create <flag-key>`  | Create a new flag                                             |
| `confidence flags update <flag-key>`  | Update flag description or variants                           |
| `confidence flags toggle <flag-key>`  | Enable or disable a flag for a client                         |
| `confidence flags target <flag-key>`  | View or update targeting rules                                |
| `confidence flags archive <flag-key>` | Archive a flag                                                |

### Events

| Command                                | Description                                                    |
| -------------------------------------- | -------------------------------------------------------------- |
| `confidence events setup`              | Set up event tracking with the wizard and your AI coding agent |
| `confidence events list`               | List all event definitions                                     |
| `confidence events get <name>`         | Get an event definition                                        |
| `confidence events create --name <id>` | Create a new event definition                                  |
| `confidence events update <name>`      | Update an event definition's schema                            |
| `confidence events delete <name>`      | Delete an event definition                                     |
| `confidence events usage <name>`       | Show recent event usage statistics                             |

### Session Recordings

| Command                                             | Description                                                |
| --------------------------------------------------- | ---------------------------------------------------------- |
| `confidence recordings setup`                       | Set up recordings with the wizard and your AI coding agent |
| `confidence recordings policy list`                 | List recording policies (`--page-size`, `--all`)           |
| `confidence recordings policy create`               | Create a recording policy for a client                     |
| `confidence recordings policy get <policy>`         | Show a policy and its rules in evaluation order            |
| `confidence recordings policy update <policy>`      | Change a policy's display name or client                   |
| `confidence recordings policy delete <policy>`      | Delete a policy (`--with-rules` to delete its rules too)   |
| `confidence recordings rule add`                    | Add a recording rule to the end of a policy                |
| `confidence recordings rule enable <rule>`          | Enable a recording rule                                    |
| `confidence recordings rule disable <rule>`         | Disable a recording rule                                   |
| `confidence recordings rule delete <rule>`          | Delete a recording rule                                    |
| `confidence recordings rule reorder <rules..>`      | Set the order a policy's rules are evaluated in            |
| `confidence recordings targeting-key show <client>` | Show available targeting keys                              |
| `confidence recordings targeting-key add`           | Add a targeting key to a client                            |

`<policy>` and `--policy` take a policy ID or `recordingPolicies/<id>`. `--client-name` takes `clients/<id>` or the client's display name. `rule add` creates a segment holding the `--audience-percentage` share of users, then a rule that records `--sample-rate` of their sessions. New rules are off until you pass `--enabled` or run `rule enable`. `rule enable`, `rule disable` and `rule delete` take the full rule name that `policy get` prints. `rule reorder --policy <policy>` takes every rule of the policy, first to last, as rule IDs or full names. `policy delete` keeps a policy that still has rules unless you pass `--with-rules`. Deleting a rule keeps the segment it used. Both delete commands ask for confirmation; pass `--force` to skip it.

### Clients

Clients identify the app that resolves flags, and their credentials hold the secret you pass to an SDK.

| Command                                                     | Description                          |
| ----------------------------------------------------------- | ------------------------------------ |
| `confidence clients list`                                   | List clients                         |
| `confidence clients get --name clients/<id>`                | Get a client                         |
| `confidence clients credentials list --client <name or id>` | List a client's credentials          |
| `confidence clients credentials prewarm <credential>`       | Warm a credential's resolver modules |

`--client` takes `clients/<id>` or the client's display name. Secrets are masked to their last four characters, in both table and JSON output. Pass `--show-secrets` to print them in full, for example when copying one into an SDK config.

`prewarm` registers the credential's module profiles so local-resolve SDKs find their module on the CDN at first start. Pick them with `--sdk java,go` or `--module-profile OPENFEATURE_MT_1` (both repeatable), or let the CLI suggest them from the client's last 7 days of resolve telemetry. The profile an SDK needs is read from `module-profiles.json` in confidence-resolver at that SDK's release tag: the version telemetry reports, or the latest release (release candidates included) for `--sdk`. When a release can't be checked (no manifest yet, unknown version, or GitHub unreachable), the CLI falls back to its bundled copy and asks you to confirm instead of registering on its own. When it can't tell which profiles the credential needs, it asks; without a TTY, or with `--json`, it prints the candidates instead and exits with code 2. `--wait` waits until each module is newly published on the CDN; if the CDN can't tell a new build from an existing one, the profile is reported as `exists`.

### Data Warehouses

| Command                                               | Description                                        |
| ----------------------------------------------------- | -------------------------------------------------- |
| `confidence warehouse setup --warehouse-type <type>`  | Set up a data warehouse with your AI coding agent  |
| `confidence warehouse list`                           | List data warehouse connections                    |
| `confidence warehouse get --name dataWarehouses/<id>` | Get a data warehouse connection                    |
| `confidence warehouse validate`                       | Validate warehouse configuration                   |
| `confidence warehouse create`                         | Create a data warehouse connection                 |
| `confidence warehouse connector create-flag-applied`  | Create flag assignment data connector              |
| `confidence warehouse connector create-event`         | Create event data connector                        |
| `confidence warehouse assignment-table create`        | Create an assignment table for experiment analysis |
| `confidence warehouse crypto-key create`              | Create a crypto key (Snowflake)                    |

### Data

Like every API command, data commands call the regional Confidence REST APIs directly with your credentials (or `--profile`). No command needs an MCP server.

| Command                                                       | Description                                       |
| ------------------------------------------------------------- | ------------------------------------------------- |
| `confidence data fact-tables list\|get\|create`               | List, get, or create fact tables                  |
| `confidence data dimension-tables list\|get\|create`          | List, get, or create dimension tables             |
| `confidence data entities list\|get`                          | List or get entities                              |
| `confidence data sql preview --from-file query.json [--wait]` | Start a preview query (may incur warehouse costs) |
| `confidence data sql status\|schema --name sqlJobs/<id>`      | Inspect a SQL job, or only its schema and issues  |

```bash
confidence data fact-tables list --filter 'displayName:purchases' --json
confidence data fact-tables get --name factTables/purchases
confidence data fact-tables create --from-file fact.json --id purchases --dry-run
confidence data sql preview --from-file query.json --wait --timeout 60
```

Every data command follows the same rules:

- **Names**: `get`, `status` and `schema` take a qualified `--name <collection>/<id>`, and fail if the response names a different resource.
- **Lists**: one page by default, with `--page-size` (1–1000) and `--page-token`. `--all` follows every page, up to 1000 pages, and fails on a repeated token rather than printing partial results. Fact and dimension tables also take `--filter`, `--order-by` and `--show-deleted`.
- **Create**: `--from-file` holds the resource itself as proto JSON (not a wrapper). The service validates it and the CLI prints its errors. `--id` picks the ID; otherwise the service generates one. The write is sent exactly once. If the connection drops, the server fails with a 5xx, or the response can't be read, the outcome is unknown: the CLI says so and tells you what to check before retrying.
- **`--dry-run`** prints the exact request (method, path, params, body) and any CLI-side options such as `--all` after validating local input. It authenticates nothing and sends no API request.
- **Output**: `--json` keeps the full response, including state and errors. A resource in a failed state still exits 0; inspect its `state`.

Things the CLI deliberately never does:

- `warehouse get` / `list` never print secrets (for example a Databricks `clientSecret` or Redshift `secretAccessKey`), even if the server returns them.
- `sql schema` never fetches or prints sample rows. It reads the job's result schema and issues only.
- `fact-tables create` rejects `skipSqlPreview: true`, so the service always validates the SQL.
- `sql preview` input is only `{ "query": "..." }`. Preview is never retried, and a timed-out `--wait` doesn't cancel the job; use `sql status`.

### SDK

| Command                  | Description                                     |
| ------------------------ | ----------------------------------------------- |
| `confidence sdk install` | Detect framework and install the Confidence SDK |
| `confidence sdk setup`   | Set up the Confidence SDK in your project       |

### Documentation

| Command                          | Description                      |
| -------------------------------- | -------------------------------- |
| `confidence docs search <query>` | Search Confidence documentation  |
| `confidence docs grep <pattern>` | Grep through documentation       |
| `confidence docs read <page>`    | Read a docs page in the terminal |

### AI Plugin

| Command                       | Description                                            |
| ----------------------------- | ------------------------------------------------------ |
| `confidence plugin install`   | Install the Confidence AI plugin for your coding agent |
| `confidence plugin update`    | Update the Confidence AI plugin to the latest version  |
| `confidence plugin uninstall` | Remove the Confidence AI plugin from your coding agent |

### Migration

| Command                         | Description                                         |
| ------------------------------- | --------------------------------------------------- |
| `confidence migrate detect`     | Scan project for third-party feature flag providers |
| `confidence migrate statsig`    | Migrate from Statsig to Confidence                  |
| `confidence migrate eppo`       | Migrate from Eppo to Confidence                     |
| `confidence migrate posthog`    | Migrate from PostHog to Confidence                  |
| `confidence migrate optimizely` | Migrate from Optimizely to Confidence               |

### MCP Servers

| Command                    | Description                                  |
| -------------------------- | -------------------------------------------- |
| `confidence mcp install`   | Install MCP servers for your AI coding agent |
| `confidence mcp uninstall` | Remove MCP server configuration              |
| `confidence mcp status`    | Check MCP server connection status           |
| `confidence mcp list`      | List available MCP servers                   |
| `confidence mcp auth`      | Refresh MCP server credentials               |

### Configuration

| Command                             | Description                                                    |
| ----------------------------------- | -------------------------------------------------------------- |
| `confidence config set <key> <val>` | Set a configuration value                                      |
| `confidence config get <key>`       | Get a configuration value                                      |
| `confidence config list`            | List all configuration values                                  |
| `confidence config reset`           | Reset configuration to defaults, keeping your telemetry choice |
| `confidence telemetry status`       | Show whether telemetry is on, and why                          |
| `confidence telemetry enable`       | Turn telemetry on for every run                                |
| `confidence telemetry disable`      | Turn telemetry off for every run                               |

### Other

| Command                 | Description                                    |
| ----------------------- | ---------------------------------------------- |
| `confidence quickstart` | Launch the interactive Confidence setup wizard |
| `confidence update`     | Update the CLI to the latest version           |
| `confidence --help`     | Show help with examples                        |
| `confidence --version`  | Show CLI version                               |

## Global Options

| Option           | Description                                                                 |
| ---------------- | --------------------------------------------------------------------------- |
| `--json`         | Force JSON output                                                           |
| `--output`       | Output format: `json`, `table`, or `plain`                                  |
| `--profile`      | Use a named auth profile                                                    |
| `--dry-run`      | Print the request without sending it                                        |
| `--debug`        | Print diagnostic output                                                     |
| `--no-telemetry` | Turn off anonymous usage telemetry for one run, see [Telemetry](#telemetry) |
| `--no-color`     | Turn off colors                                                             |
| `--help`         | Show help                                                                   |
| `--version`      | Show version number                                                         |

## Shared Command Options

These options are available on the `migrate`, `mcp`, `plugin` and `sdk` commands, and on `flags setup`, `events setup` and `recordings setup`. `warehouse setup` takes `--ide` only.

| Option  | Description                                                          |
| ------- | -------------------------------------------------------------------- |
| `--dir` | Target project directory                                             |
| `--ide` | AI coding agent: `claude`, `codex`, `grok` (`cursor` still accepted) |

## Output Formats

The CLI auto-detects the best output format: tables in interactive terminals, JSON when piped. Override with `--json` or `--output`:

```bash
confidence events list --json              # Force JSON
confidence whoami --output plain           # Force plain text
confidence events list | jq '.data.eventDefinitions[].name' # Pipe-friendly JSON
```

## Telemetry

The CLI sends anonymous usage data so we can see which commands people use and where they fail. It stores nothing on your machine to recognize you, and nothing it sends identifies you, your account or your project.

Each command sends two events: one when it starts and one when it ends. They contain:

- the command name, such as `flags.list`, but never its arguments or flag values
- whether it completed or failed, how long it took, and for a failure the error's class name (never its message)
- a random ID for that one run, which is not saved
- the CLI version, OS, CPU architecture and Bun version
- whether it runs in CI or a terminal, and which AI coding agent runs it, if one says so in its environment (Claude Code, Cursor, Codex, Gemini CLI)

To turn telemetry off:

```bash
confidence telemetry disable   # saved, applies to every run
DO_NOT_TRACK=1 confidence ...  # this shell only (https://donottrack.sh)
CONFIDENCE_TELEMETRY=false confidence ...
confidence <command> --no-telemetry
```

`confidence telemetry status` shows whether telemetry is on and which setting decided it. The first setting that applies wins: `DO_NOT_TRACK`, then `--no-telemetry`, then `CONFIDENCE_TELEMETRY`, then the saved setting. Without any of these, telemetry is off in CI and on everywhere else.

## License

[Apache License 2.0](../../LICENSE)
