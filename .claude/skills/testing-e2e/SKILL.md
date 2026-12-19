---
name: testing-e2e
description: >
  E2E test framework using Bun.Terminal pseudo-terminals, mock servers,
  and navigation helpers. Framework lives in packages/testing/src/e2e/,
  imported via @spotify-confidence/testing/e2e.
version: '0.3'
---

# E2E Testing

Load the `testing` skill first for general philosophy — this skill adds the e2e-specific framework.

E2E tests spawn the **compiled native binary** (`packages/cli/dist/native/confidence`, opened as `confidence quickstart`) in a real pseudo-terminal (`Bun.spawn` with `terminal`), send keystrokes, and assert on terminal output. They exercise real code paths — not dry-run stubs.

```bash
bun run test:e2e   # Compile the binary + run all e2e tests (not included in `bun run test` / `bun run qa`)
bun run --filter @spotify-confidence/quickstart test:e2e:run # Rerun without recompiling; E2E_CLI_PATH picks another binary
```

## Layout

- **Framework** — `packages/testing/src/e2e/` (session factory, terminal session, mocks, navigation helpers)
- **Tests** — `packages/quickstart/__tests__/e2e/*.e2e.ts`
- **Preload** — `packages/quickstart/__tests__/e2e/preload.ts` (starts the mock server and sets `E2E_CLI_PATH`; each session creates its own IDE binaries and isolated `PATH`)
- **Config** — `packages/quickstart/bunfig.e2e.toml` (`bun --config=bunfig.e2e.toml test`: no MSW; the script adds `--parallel` (each file gets its own process and mock server) and `--timeout 60000` and passes the `*.e2e.ts` files explicitly, since discovery only finds `*.test.*`)
- **Snapshots** are Bun's format (`__snapshots__/*.snap`); update with `bun run test:e2e:update`.

Import everything from one sub-path:

```ts
import {
  createSession,
  navigateToPlugins,
  navigatePastAuth,
} from '@spotify-confidence/testing/e2e';
```

## Core API

### `createSession(opts?)`

Spawns the CLI in a pty with an isolated temp project dir. Returns a disposable `TerminalSession`. Key options: `project` (`'react'` | `'empty'`), `token` (pre-seed JWT), `config` (pre-seed `config.json` values like `{ ide: 'cursor' }`). See source JSDoc for the full option set.

### `TerminalSession`

| Method                | Purpose                                                      |
| --------------------- | ------------------------------------------------------------ |
| `press(key)`          | Named key (`'Enter'`, `'ArrowDown'`, `'Space'`) or character |
| `pressRepeat(key, n)` | Press a key `n` times                                        |
| `waitForText(text)`   | Poll until text appears (scoped to since last checkpoint)    |
| `waitForText([a, b])` | Poll until any string appears; returns the matched one       |
| `checkpoint()`        | Mark position — subsequent waits/snapshots scope after this  |
| `snapshot()`          | VT100-rendered, normalized output since checkpoint           |
| `waitForExit()`       | Wait for exit; returns exit code                             |

### Navigation Helpers

Pre-built functions that advance through wizard screens. Each takes a `TerminalSession`:

- `navigatePastWelcome` → lands at SelectGoal
- `navigatePastGoalSelection` → lands at Authenticate
- `navigatePastAuth` → lands at InstallPlugins
- `navigateToGoalSelection` / `navigateToPlugins` / `navigateToConnectTools` / `navigateToOnboarding` — cumulative shortcuts from start
- `selectIdeAndOnboard(session, downPresses)` — selects nth IDE and runs through to Done

## Writing Rules

- **File naming**: `*.e2e.ts` (not `.test.ts`)
- **Use `createSession()` per test** for full isolation.
- **Use `using`** for automatic cleanup: `using session = createSession()`.
- **Use `checkpoint()`** between screens to scope assertions to the current screen.
- **Assert positively** — prefer `waitForText('expected')` over `not.toContain(...)`.
- **Use navigation helpers** to skip past earlier screens.

## Example

```ts
import { createSession, navigateToPlugins } from '@spotify-confidence/testing/e2e';

describe('plugin installation', () => {
  it('installs plugins for the detected IDE', async () => {
    using session = createSession();

    await navigateToPlugins(session);
    await session.waitForText('Which CLI agent');
    session.checkpoint();
    await session.press('Enter');

    await session.waitForText('Plugin set up successfully');
  });
});
```
