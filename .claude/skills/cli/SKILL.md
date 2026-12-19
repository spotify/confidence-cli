---
name: cli
description: Structure, commands, output formatting, and conventions for the packages/cli/ package
version: '0.4'
---

# CLI Package

The `packages/cli/` package — the `confidence` binary for managing Confidence feature flags, events, session recordings, and configuration. Published as `@spotify-confidence/cli`.

## Build

No JS build: `bun run try` runs `bin/cli.ts` with Bun, and `bun run build` (`scripts/compile.ts`) compiles the native binary from source, with `core`, `shared-kernel` and `quickstart` bundled in. Unit tests run the source with `bun test`; e2e tests drive the compiled binary through `Bun.Terminal`. Releases ship that binary, distributed through per-platform npm packages (`scripts/pack-npm.ts`, `npm/`) and GitHub release downloads (`install.sh`). Don't read package files at runtime (no `readFileSync` next to `import.meta.url`): import them so the binary embeds them.

## Command Architecture

Each command exports a yargs command object:

```ts
export const exampleCommand = {
  command: 'example',
  describe: 'One-line description',
  builder(yargs: Argv) { ... },
  async handler(argv: Record<string, unknown>) { ... },
};
```

For parent commands with subcommands, use `noop` from `@spotify-confidence/shared-kernel` as the empty builder, not `() => {}`.

### Command Types

- **Standalone** — `login`, `signup`, `logout`, `whoami`, `config`, `telemetry`, `update` — directly perform their action
- **API commands** — `flags`, `events`, `recordings`, `docs`, `warehouse`, `data`, `clients` — CRUD operations against Confidence APIs via each feature's `features/<x>/api.ts` client (`#network/*` holds only the shared HTTP client and config)
- **REST commands** — `data fact-tables|dimension-tables|entities|sql` (Metrics API), `warehouse` (Metrics, Connectors and IAM APIs), `events` (Events API), `flags` (Flags and IAM APIs), `recordings` (Recording, Flags and IAM APIs) and `clients` (IAM API) — call the Confidence REST APIs through the shared client (see below).
- **Integration** — `mcp`, `plugin`, `sdk`, `migrate` — manage IDE tooling and SDK setup
- **Setup** — `flags setup`, `events setup`, `recordings setup` — delegate to quickstart TUI with pre-selected features
- **TUI launcher** — `quickstart` — launches the full interactive wizard

Shared yargs option definitions live in `src/commands/options.ts`.

API commands build a `RestOperation` in their feature's `api.ts` and run it with `runRestOperation(argv, build)` (`#network/rest`), which handles auth, `--dry-run` and errors. Other commands handle `--dry-run` with `dryRunGuard(argv, payload)` (`#utils/dry-run.ts`); no telemetry is sent on dry runs. No command calls the Confidence MCP servers; `mcp` and `plugin` only install them for IDEs. The one MCP call left is `docs search`, which uses the docs site's public Mintlify MCP.

### Subpath Imports

`#commands/*`, `#features/*`, `#input/*`, `#output/*`, `#network/*`, `#utils/*`, `#meta` — subpath imports from `package.json`; use these for cross-domain imports within the CLI package.

## Output Formatting

All structured output goes through `src/output/`:

- **`resolveFormat()`** — priority: `--json` flag → `--output` flag → TTY detection (TTY → table, pipe → JSON)
- **`formatJson()`** — wraps data in `{ data, meta? }` envelope
- **`formatTable()`** — dynamically-sized columns with Unicode separators

Commands never call `JSON.stringify` directly.

## REST Commands

`network/rest/` (`#network/rest/index.js`) holds the REST resource client every API command shares. Each resource type names its service from `REST_SERVICES` in shared-kernel, which picks the regional host:

- **`api.ts`** — `send()`, one authenticated request to the token's regional API. Redirects are refused, so a write is never replayed or sent elsewhere.
- **`resources.ts`** — `ResourceType` (service, collection, and optionally the create ID parameter and the CLI commands that list and show it), name validation, list paging (`--all` follows page tokens up to 1000 pages and fails on a repeated token), gets that check the response names the requested resource, and `checkHint` for unknown outcomes.
- **`operations.ts`** — each command builds one `RestOperation`: the request it sends first, `local` options that change how the CLI runs it (such as `--all`), an optional `render`, and `run`. Creates go through `sendOnce`: only a 4xx counts as rejected; after a 5xx, dropped connection or unreadable response the outcome is unknown, so the CLI says so and points at the command to check (`checkHint`) instead of retrying.
- **`render.ts`** — `renderRecord` (the default) and `renderList(key, columns)`; an operation can pass its own `render`.
- **`request.ts`** — `runRestOperation(argv, build)` validates input by building the operation, then either prints `{ request, local }` for `--dry-run` (no login, nothing sent) or runs it. Every failure prints through `printApiError`, which redacts tokens.

Each API-backed feature keeps its requests in `features/<x>/api.ts`: its `ResourceType`s and one function per request that returns a `RestOperation` (`createFlagOperation`, `updateEventOperation`, `previewSqlOperation`, ...), including any extra calls in `run`, such as resolving `--client` display names through `features/iam/clients.ts`. Command handlers only read and validate `argv`, then pass the result to `runRestOperation(argv, () => xOperation(...))`; a handler may add its own `render` for output. A handler may still call the generic `listOperation`, `getOperation` or `createOperation` directly, since those take only a resource type and a name or body. It never builds a `RestCall`, calls `send`/`sendOnce`, or shapes a request body for a custom endpoint itself. An operation can set `confirm` (asked after `--dry-run`, before login).

Rules the data commands keep:

- Never print warehouse secrets: configs are reduced to an allowlist of public fields, since the API marks secrets `INPUT_ONLY` but the CLI should not rely on that.
- Never fetch or print SQL sample rows, which can hold customer data. `sql schema` reads the job itself, so it also works after the result table expires.
- Reject `skipSqlPreview: true` on table creates, so the service always validates the SQL. `skipSqlPreview: false` (as returned by `get`) is accepted.
- Protobuf JSON leaves out default enum values and empty repeated fields, so a missing list is empty and a missing job state is `STATE_UNSPECIFIED`.

Tests mock every REST service (`REST_SERVICES`: metrics, events, flags, iam, connectors) with `restReturns`, `restFails` and `restRequests` from `@spotify-confidence/testing`, e.g. `restReturns('metrics', 'GET /v1/entities', { body })`.

## Quickstart Integration

`launchQuickstart()` in `src/features/quickstart/launch.ts` maps feature names to goal IDs (`flags` → `feature-flags`, etc.), dynamically imports `startTui` from `@spotify-confidence/quickstart`, and passes through CLI options.

## Hard Constraints

- Commands must not contain UI rendering logic — delegate to quickstart for TUI flows.
- Auth logic lives in `@spotify-confidence/core`, not in command handlers.
- The CLI must not import from quickstart's internal modules — only from its public `startTui` export.
- Use `noop` from `@spotify-confidence/shared-kernel` for empty yargs builders, not `() => {}`.
