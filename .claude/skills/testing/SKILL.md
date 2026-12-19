---
name: testing
description: >
  Testing philosophy, conventions, mocking rules, and UI test
  framework for unit and integration tests across all packages.
version: '0.6'
---

# Testing Guidelines

Testing philosophy, conventions, and tooling for the monorepo. For e2e tests, also load the `testing-e2e` skill.

## Philosophy

Test **observable behavior**, never implementation details.

- For TUI screens: assert on rendered terminal output (`lastFrame()`), never on store internals.
  - Prefer `renderApp()` — renders the full app relying on `createProjectDir()` for context.
  - Use `renderScreen()` when a screen depends on state normally set by a prior screen.
- For store/state: assert on the public API and its effects, not internal atom values.
- For CLI commands: test output and side effects, not argument assembly.

**When unsure whether something is observable behavior — ask before writing the test.**

## Mocking

Tests run on `bun test`. Import the test API from `bun:test` in every file (`describe`, `it`, `expect`, `mock`, `spyOn`, …); there are no globals.

- **MSW for HTTP** — intercepts at the network level. Never mock `fetch` with `mock()` or `mock.module()`.
- **Only mock non-emulatable boundaries** — prefer `createProjectDir()` over mocking filesystem.
- **Module mocks come first, then the code under test.** `mock.module()` isn't hoisted, and in Bun 1.4.5 it doesn't reach modules that imported the target before the mock. Register mocks at the top of the file, then `await import()` everything that should see them:
  ```ts
  const detectInstalledPlugins = mock().mockReturnValue([]);
  const realCore = { ...(await import('@spotify-confidence/core')) };
  mock.module('@spotify-confidence/core', () => ({ ...realCore, detectInstalledPlugins }));

  const { runCli } = await import('../helpers/run-command.js');
  ```
- **Never mock Node built-ins** (`node:child_process`, …): bun test can't swap them for modules that already imported them, so the real one runs (lint rule). Mock the repo module that wraps them (`@exec/exec.js`), or use `stubPathCommands()` and `BROWSER=none`.
- **Never touch the real home directory.** Use `isolateHome()`; code reads the home directory through `homeDir()` from core, never `os.homedir()` (Bun caches it at startup).
- `mocked(fn)` (typed access to a module-mocked function) and `stubEnv(key, value)` (restored after each test) come from `@spotify-confidence/testing/mocks`. The preload clears mock calls, restores env stubs and resets `process.exitCode` after each test.
- Never mock the module under test.
- MSW setup (`listen`, `resetHandlers`, `close`) belongs in `packages/testing/src/msw/setup.ts`.
- **MCP tool calls** go through the MSW MCP server, never a mocked `mcpCallTool`: queue results with `mcpToolReturns(mcpText(...) | mcpJson(...))` or `mcpToolFails(message)`, and read `mcpToolCalls()` only when the call itself is the command's only effect.
- **Other HTTP APIs** have MSW fakes in `@spotify-confidence/testing` too (e.g. `metricsReturns`, `accountCreated`) — use them instead of mocking fetch.
- **CLI command tests** run the real parser via `runCli(args)` (`packages/cli/__tests__/helpers/`, built from `buildCli()`, the same as the binary).

## Test Infrastructure Imports

Import from specific sub-paths:

```ts
import { buildTestJwt, prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { createProjectDir } from '@spotify-confidence/testing/scaffold';
import { isWindows } from '@spotify-confidence/shared-kernel';
import { server, mcpToolReturns } from '@spotify-confidence/testing'; // MSW helpers only
import { waitFor } from '@spotify-confidence/testing/async';
import { createSession } from '@spotify-confidence/testing/e2e';
```

## UI Testing Framework

`packages/quickstart/__tests__/ui/testing-framework/` provides `renderScreen()`, `renderApp()`, `act()`, `delay()`, `waitFor()`, key constants, and mock child process helpers.

## Test Structure

**AAA pattern** in every test. Name the system under test **`sut`**.

- 3 lines or fewer: no blank lines needed.
- Longer: blank lines between AAA sections.
- Each section >3 lines: add `// Arrange`, `// Act`, `// Assert` comments.

## Conventions

- Files: `.test.ts` / `.test.tsx`. Test names describe behavior from the consumer's POV.
- One assertion concern per test (multiple `expect` calls fine if same behavior).
- No snapshot tests unless explicitly requested.
- Prefer `using` for disposable resources.
- Prefer `waitFor` over `await delay` for TUI assertions.
- Prefer `createProjectDir()` for project context in screen tests.
