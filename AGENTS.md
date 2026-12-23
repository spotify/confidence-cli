# Confidence CLI

CLI tools for setting up and integrating [Confidence](https://confidence.spotify.com/) with user projects.

## Monorepo Structure

Bun workspace with five packages under `packages/`:

| Package                   | Published                              | Purpose                                                                                                                                                                                                                                                        |
| ------------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/shared-kernel/` | No (private)                           | Cross-domain types (`AuthState`, `IdeId`, `OnboardingGoal`, etc.), shared endpoints/claims/file names (`endpoints.ts`), goals (`goals.ts`), and lightweight helpers (`noop`, `isDefined`, `isWindows`). Breaks circular dependencies between core and testing. |
| `packages/core/`          | No (private)                           | Shared infrastructure — api, auth, config, telemetry, exec, system, sdk, mcp, utils, constants, frameworks, integrations, providers. Depends on `shared-kernel`.                                                                                               |
| `packages/testing/`       | No (private)                           | Test infrastructure — auth scaffolds, project scaffolds, terminal helpers, MSW handlers. Sub-path exports: `/auth`, `/scaffold`, `/terminal`, `/async`, `/msw`, `/e2e`. Depends on `shared-kernel`.                                                            |
| `packages/quickstart/`    | Yes (`@spotify-confidence/quickstart`) | Interactive TUI wizard. Depends on `core` and `shared-kernel`.                                                                                                                                                                                                 |
| `packages/cli/`           | Yes (`@spotify-confidence/cli`)        | CLI for managing Confidence (flags, events, recordings, config). Depends on `quickstart`.                                                                                                                                                                      |

### Dependency graph

```
shared-kernel (shared leaf)
    ▲
    ├── core (infrastructure)
    ├── testing (test scaffolds)
    ├── quickstart (TUI wizard) ──► core
    └── cli (CLI) ──► quickstart ──► core
```

### packages/core/ modules

- **`api/`** — HTTP client, types, and base request helpers for Confidence APIs
- **`auth/`** — Hosted device authorization + token persistence
- **`config/`** — Persistent CLI configuration (read/write/reset)
- **`telemetry/`** — Analytics + session tracking
- **`exec/`** — Running external commands (spawn, execFile, isOnPath)
- **`system/`** — Environment vars, filesystem helpers, system checks
- **`sdk/`** — SDK metadata + options
- **`mcp/`** — MCP client and server type definitions
- **`utils/`** — Generic utilities (prompt-utils, semver)
- **`constants.ts`** — Confidence URLs + env-derived values
- **`frameworks/`** — Framework detection (react, nextjs, node, go, java, kotlin, python, swift)
- **`integrations/`** — IDE integration strategies (claude, cursor, codex, grok) + MCP, skills, chat
- **`providers/`** — Provider detection (Statsig, Eppo, PostHog, Optimizely) + dependency scanners

### packages/quickstart/ structure

- **`bin/cli.ts`** — Entry point (yargs, launches TUI)
- **`src/commands/`** — CLI command definitions (default, help) + shared yargs `options.ts`
- **`src/features/`** — Vertical feature slices (`onboarding/` prompt builder)
- **`src/ui/`** — Ink/React TUI (screens, components, hooks, theme, store, router); `ui/lib/session.ts` holds `WizardSession`, `ScreenId`, `createSession`. `screen-registry.tsx` holds per-screen metadata; onboarding-only components live in the `onboard-project` slice.

### packages/cli/ structure

- **`bin/cli.ts`** — Entry point (yargs, `confidence` binary)
- **`src/commands/`** — Command definitions (login, signup, logout, whoami, config, flags, events, recordings, docs, mcp, plugin, sdk, migrate, update, quickstart, warehouse, data, clients, telemetry) + shared yargs `options.ts`
- **`src/features/`** — Feature implementations (docs, events, flags, iam, ide, mcp, migrate, plugin, quickstart, recordings, sdk, signup, update, warehouse, data). Each API-backed feature owns its client in `features/<x>/api.ts`
- **`src/input/`** — Input parsing (file reading, aliases, resolve)
- **`src/output/`** — Output formatters (json, table, format detection)
- **`src/network/`** — Shared HTTP client and API config only
- **`src/utils/`** — Shared utilities (auth, safely, telemetry, validation)

## Key Patterns

- **Reactive state**: session state is the nanostores `$session` atom in `ui/store.ts`, changed through `store` setters. Screens read it with `useSession()`.
- **Screen navigation**: `WizardRouter` uses a state-machine transition map (`ui/lib/screen-transitions.ts`) with a history stack for back navigation. Screens navigate via the type-safe `useNavigation(ScreenId.X)` hook, calling `nav.to('event')` or `nav.back()`. Adding a branch is one new edge in the transition map.
- **Screen slices**: Every screen is a subdirectory under `src/ui/screens/` containing the component, a barrel `index.ts`, and collocated `log-messages.ts` + `telemetry-events.ts` + `actions.ts`. Slices with side-effect hooks also contain their hooks. Shared log/telemetry factories stay in `ui/lib/`. Slices that compute initial state at mount time have a collocated `useInitial*` hook. To add a screen: create subdir in `screens/`, add component + barrel + slice files, add `ScreenId` enum value, register in `screen-registry.tsx`, add transitions in `ui/lib/screen-transitions.ts`.
- **IDE strategy pattern**: Each IDE (Claude Code, Cursor, Codex, Grok Build) is a self-contained `IdeIntegration` object under `packages/core/src/integrations/`. Adding a new IDE means creating one subdir and adding it to the registry.
- **No product knowledge in TUI**: The TUI is a generic wizard shell. Confidence-specific domain logic belongs in the Claude Code Skill and MCP tools, not in the UI layer.

## Development

Development needs only [Bun](https://bun.com) (`brew install oven-sh/bun/bun`): it installs dependencies, runs the TypeScript source and the tests (`bun test`), and compiles the release binary. There is no JS build step. Node.js is only needed by the e2e tests, whose scaffolded projects are JS/TS (the wizard's system check requires Node.js only for JS/TS frameworks, whose SDKs install with npm), and by npm users at install time.

If your `~/.npmrc` points at a private npm mirror, add or update dependencies with `bun install --registry https://registry.npmjs.org/`: otherwise `bun.lock` records the mirror's tarball URLs, which CI can't reach (and CI rejects).

Run package scripts with `bun run <script>`. Note that `bun test` is Bun's own test runner, not the `test` script: use `bun run test`.

`scripts/toolchain.test.ts` keeps the repo on Bun's tools: it rejects ESLint, Prettier, Vitest, pnpm and similar packages, configs and commands, `bun lint` without `--threads=`, `[lint]` or `[fmt]` outside the root `bunfig.toml`, unpinned `setup-bun` steps, and packages missing from the root `tsconfig.json` references (`bun run typecheck` checks those). Bun's version is pinned once, in `packageManager`.

```bash
bun install                                           # Install all workspace deps
bun run --filter @spotify-confidence/quickstart try  # Run the wizard from source with Bun
bun run --filter @spotify-confidence/cli try         # Run the CLI from source with Bun
bun run test                                         # Run all unit tests (one bun test run, each file isolated)
bun run test:e2e                                     # Compile the binary + run the e2e tests against it
bun run lint                                         # bun lint + bun fmt --check across the repo (bun run lint:fix fixes)
bun run typecheck                                    # TypeScript type checking across all packages
bun run qa                                           # Run all checks: typecheck + lint + test
bun run build                                        # Compile the native binary for this machine → packages/cli/dist/native/confidence
```

### Distribution

The CLI ships as a Bun-compiled native binary, quickstart wizard included (`packages/cli/scripts/compile.ts`). Like Claude Code on npm, `@spotify-confidence/cli` holds only a stub bin, a postinstall (`packages/cli/npm/install.cjs`) and a Node fallback wrapper; the binary comes from one optional `@spotify-confidence/cli-<platform>` package per platform. `@spotify-confidence/quickstart` is a thin alias for `confidence quickstart`. `scripts/pack-npm.ts` lays these packages out in `dist/npm/`; never publish the workspace packages themselves. Releases also attach the binaries to the GitHub release for `install.sh`.

Releases are attested (GitHub artifact attestations). Developer ID / Authenticode signing happens outside this repo, with no signing credentials stored here; see `docs/releasing.md`.

Code that runs in the binary must not read its own files at runtime: import them (`with { type: 'text' }` / `'json'`) so they are bundled.

Per-package commands:

```bash
bun run --filter @spotify-confidence/core test       # Core unit tests only
bun run --filter @spotify-confidence/quickstart test # Quickstart unit tests only
bun run --filter @spotify-confidence/cli test        # CLI unit tests only
bun run --filter @spotify-confidence/cli build       # Native binary for this machine
bun packages/cli/scripts/compile.ts --all             # Every release platform → packages/cli/dist/native/<platform>/
```

## Tech Stack

- TypeScript (strict mode, NodeNext modules)
- Ink 7 + React 19 (TUI rendering)
- @inkjs/ui (Select, TextInput, Spinner, etc.)
- nanostores (reactive state)
- yargs (CLI parsing)
- bun test (unit tests; e2e tests drive the binary through `Bun.Terminal`)
- Bun (runs the source in development; compiles the native release binary)
- Bun workspaces (monorepo; `bun install`)

## Confidence MCP Tools

The CLI works alongside Confidence MCP servers:

- `confidence-flags` — Feature flag management (create, list, resolve, target, archive)
- `confidence-docs` — Documentation search and SDK integration guides

These are accessed via the Claude Code Skill, not directly from the TUI.

## Conventions

- **Cross-package imports** use npm package names: `import { authenticateWithDevice } from '@spotify-confidence/core'`, `import type { IdeId } from '@spotify-confidence/shared-kernel'`.
- **Within quickstart**, use subpath imports (`#commands/*`, `#features/*`, `#ui/*`, declared in its `package.json` `imports`) for cross-domain imports. Keep relative imports within the same domain. They resolve per package, so the CLI can bundle and typecheck quickstart's source without sharing its aliases.
- **Within cli**, use the `#` subpath imports from its `package.json` (`#commands/*`, `#features/*`, `#input/*`, `#output/*`, `#network/*`, `#utils/*`, `#meta`) for cross-domain imports. Keep relative imports within the same domain.
- **Within core source** (`packages/core/src/`), use relative imports. Core's `__tests__/` may use its `#` subpath imports (`#auth/*`, `#integrations/*`, etc.).
- **Test imports** from `@spotify-confidence/testing` use sub-path exports: `@spotify-confidence/testing/auth`, `@spotify-confidence/testing/scaffold`, `@spotify-confidence/testing/terminal`, `@spotify-confidence/testing/async`, `@spotify-confidence/testing/e2e`. The root `@spotify-confidence/testing` export holds only the MSW server and handler helpers.
- Use `@inkjs/ui` components over standalone `ink-*` packages.
- Screens go in `packages/quickstart/src/ui/screens/` (as slices), reusable components in `components/`.
- Shared modules (`hooks/`, `lib/`, `components/`) must never import from screen slices. If a type is needed by both, put it in `ui/lib/`.
- Framework integrations each get their own subdir under `packages/core/src/frameworks/`.
- All state mutations go through `store` setters so reactivity works.
- Enums for screen IDs, not string literals.
- Prefer `AbortController` for removing event listeners instead of manual `removeEventListener`.
- All commits must follow Conventional Commits. The `commit-msg` hook enforces this via commitlint.
- Run `bun run qa` before pushing to ensure CI will pass.
- When writing or modifying code, always use the `architecture` and `coding-conventions` skills first.
- When writing, modifying, or adding any test file (unit, integration, or e2e), always use the `testing` skill first. For e2e tests, also load `testing-e2e`.
- When working on the `packages/cli/` package, load the `cli` skill.
- When making commits or working with the CI/release pipeline, use the `development-harness` skill for guidelines.

## Skills (Mandatory)

Before making any changes, agents MUST load the relevant skill(s) from `.claude/skills/`. These skills contain the authoritative guidelines for this project — architecture constraints, coding conventions, testing philosophy, and development harness rules. Skipping them leads to guideline violations.

| Skill                 | When to load                | Key rules                                                                                                                                       |
| --------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `architecture`        | Any code change             | Monorepo structure, dependency graph, domain separation, package boundaries, cross-package imports                                              |
| `coding-conventions`  | Any code change             | TypeScript style (`type` over `interface`, `satisfies never`, object params for 4+ args), import ordering, module exports, linting, React hooks |
| `auth`                | Authentication changes      | Hosted device authorization, token persistence, Auth0 config, JWT handling, regional endpoints                                                  |
| `cli`                 | `packages/cli/` changes     | Command architecture, output formatting, config feature, quickstart integration, `#` imports                                                    |
| `ink-tui`             | Any TUI/screen change       | Ink rendering model, `@inkjs/ui` over standalone packages, `Colors`/`Icons`/`HAlign`/`VAlign` from `styles.ts`, named functions in `useEffect`  |
| `integrations`        | IDE integration changes     | Strategy pattern, self-contained IDE subdirs, adding new IDEs, MCP/chat/plugin flows                                                            |
| `testing`             | Any test change or addition | Observable behavior only, AAA pattern, `sut` naming, `using` for disposables, `waitFor` over `delay`, MSW for HTTP mocks                        |
| `testing-e2e`         | E2E test changes            | `Bun.Terminal` framework, `createSession()`, `press('Enter')`, `waitForText`, `checkpoint`, navigation helpers                                  |
| `development-harness` | Commits, CI, releases       | Conventional Commits, `bun run qa` before push, pre-commit hooks, release-please                                                                |
| `workflows`           | Workflow changes            | Hash-pinned actions with version comments, minimal permissions, per-secret references                                                           |
