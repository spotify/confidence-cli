---
name: integrations
description: IDE integration strategy pattern and guidelines for the packages/core/src/integrations/ module
version: '0.6'
---

# IDE Integrations Guidelines

Structure, constraints, and conventions for IDE integrations in `packages/core/src/integrations/`.

## Strategy Pattern

Each supported IDE (Claude Code, Cursor, Codex, Grok Build) is a self-contained object in its own subdirectory. This eliminates per-IDE `switch` statements and makes adding a new IDE a single-directory change.

Each subdir exports an `IdeDefinition`; `registry.ts` derives `isCliInstalled()` and `label` to make the full `IdeIntegration`. See `types.ts` for the contract.

IDEs whose CLI cannot install plugins set `supportsPluginCli: false` instead of throwing; `skills/plugin.ts` then delivers skills locally only. A renamed IDE sets `supersededBy` (Cursor → `grok`): it stays a valid `--ide` value, but `getOfferedIntegrations()` only offers it to people still using it. `connectMcpServer` receives only `{ serverName, projectDir }`: look up url/type/headers with `getMcpServer()` from `mcp/servers.ts`. Never write an `Authorization` header: the IDE signs in to the MCP servers itself (OAuth) and refreshes the token, and a fixed header turns that off. `detectMcpStatuses` reports `installed`, `not-installed`, or `needs-update` for entries an older CLI wrote with a token (built with `mcpStatuses()`); each IDE's `mcpSignInHint` says how its user signs in.

Callers resolve the strategy via `getIntegration(ide)` and pass narrow option objects, never quickstart wizard state; prompt text is built by the caller.

## Module Structure

| Path                    | Purpose                                                                                          |
| ----------------------- | ------------------------------------------------------------------------------------------------ |
| `claude/`               | Claude Code integration (paths, naming, plugins, mcp/, chat, onboarding, prepare)                |
| `cursor/`               | Cursor integration — superseded by `grok`, no plugin CLI (`supportsPluginCli: false`)            |
| `codex/`                | Codex integration (same file structure; MCP config in TOML)                                      |
| `grok/`                 | Grok Build integration, driven through the `grok` CLI (`cli.ts` instead of `paths.ts`)           |
| `mcp/`                  | Shared MCP server definitions (`servers.ts`), preference                                         |
| `skills/`               | Skill file management (local installation, plugin-based delivery)                                |
| `chat.ts`               | `spawnChat()` — hands the terminal to an IDE agent, reports a missing CLI                        |
| `registry.ts`           | IDE definitions, `getIntegration()` and related lookups                                          |
| `types.ts`              | `IdeIntegration` / `IdeDefinition` and related types                                             |
| `stream-json.ts`        | JSON streaming utilities for IDE exec output                                                     |
| `onboarding-process.ts` | Shared onboarding runner (spawn, line parsing, status dispatch) — IDEs supply args + line parser |
| `json-config.ts`        | Read/write helpers for JSON config files                                                         |
| `cli-version.ts`        | `checkCli()` — shared IDE CLI presence / minimum-version check used by `prepare.ts`              |
| `errors.ts`             | `ProcessExitError` and spawn/onboarding error helpers                                            |
| `utils.ts`              | Shared integration helpers                                                                       |

## Hard Constraints

- **IDE subdirs are self-contained** — no imports from other IDE subdirs. Each contains `index.ts`, `naming.ts`, `plugins.ts`, `mcp/`, `chat.ts`, `onboarding.ts`, `prepare.ts`, plus its config locations (`paths.ts`, or `cli.ts` for Grok). May import shared modules — never `../registry.js` or each other.
- **No switch-on-IDE outside strategies** — code outside `integrations/` must not branch on `IdeId`. Use `getIntegration(ide)` and call strategy methods.
- **Dependency direction** — integrations imports from `shared-kernel` and other core modules, never from `quickstart` or `cli`.
- **Clean-dev script** — when changing MCP-related code, verify `scripts/clean-dev-env.sh` still cleans up correctly. Update it when adding a new IDE.

## Adding a New IDE

1. Create `packages/core/src/integrations/<ide-name>/` with `index.ts`, `naming.ts`, `plugins.ts`, `mcp/`, `chat.ts`, `onboarding.ts`, `prepare.ts`
2. Export a `const <name>Integration: IdeDefinition`
3. Add it to `DEFINITIONS` in `registry.ts` and to `IdeId` in shared-kernel
4. Update `scripts/clean-dev-env.sh`

## Codex Runtime Constraints

- **Shell environment policy** — always pass `-c 'shell_environment_policy.inherit="core"'` in Codex `exec` spawn args, otherwise `npm install` times out on corporate networks.
- **Event batching** — Codex `exec --json` only emits `item.completed` events (no incremental deltas). Status lines only appear after a full message turn. Claude Code, Cursor and Grok Build stream incrementally.
