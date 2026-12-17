import type { Mock } from 'bun:test';

// Helpers `bun test`'s vitest-compatible `vi` doesn't have.

type AnyFunction = (...args: never[]) => unknown;

/** `fn` typed as the mock a test put in its place (with `vi.mock` or `vi.spyOn`). */
export function mocked<T extends AnyFunction>(fn: T): Mock<T> {
  return fn as unknown as Mock<T>;
}

const originalEnv = new Map<string, string | undefined>();

/**
 * Sets `process.env[key]` for the current test; `undefined` removes it.
 * The test preload restores every stubbed variable after each test.
 */
export function stubEnv(key: string, value: string | undefined): void {
  if (!originalEnv.has(key)) originalEnv.set(key, process.env[key]);
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}

/** Restores every variable `stubEnv` changed. */
export function restoreEnv(): void {
  for (const [key, value] of originalEnv) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  originalEnv.clear();
}
