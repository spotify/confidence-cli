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

Tests run on `bun test` with Vitest's API as globals (`globals = "vitest"` in each `bunfig.toml`): `describe`, `it`, `expect`, `vi`, … need no import.

- **MSW for HTTP** — intercepts at the network level. Never mock `fetch` with `vi.fn()` or `vi.mock()`.
- **Only mock non-emulatable boundaries** — prefer `createProjectDir()` over mocking filesystem.
- **Mock modules with `vi.mock`**, which Bun hoists above the imports, so the code under test sees the mock. Use `importOriginal` for a partial mock, and `vi.hoisted()` for values the factory needs:
  ```ts
  vi.mock('@spotify-confidence/core', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@spotify-confidence/core')>()),
    detectInstalledPlugins: vi.fn().mockReturnValue([]),
  }));
  ```
  Don't use `mock.module` from `bun:test`: it isn't hoisted and misses modules that already imported the target (lint rule).
- **Never touch the real home directory.** Use `isolateHome()`; code reads the home directory through `homeDir()` from core, never `os.homedir()` (Bun caches it at startup).
- Use `vi.mocked(fn)` and `vi.stubEnv(key, value)`. The preload clears mock calls, unstubs env variables and resets `process.exitCode` after each test.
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
