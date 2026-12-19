import type { Mock } from 'bun:test';

type AnyFunction = (...args: never[]) => unknown;

/** `fn` typed as the mock a test put in its place (with `mock.module` or `spyOn`). */
export function mocked<T extends AnyFunction>(fn: T): Mock<T> {
  return fn as unknown as Mock<T>;
}

const originalEnv = new Map<string, string | undefined>();

function setEnv(key: string, value: string | undefined): void {
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}

/**
 * Sets `process.env[key]` for the current test; `undefined` removes it.
 * Returns a `Disposable` that restores only `key` to its previous value.
 * The test preload also calls `restoreEnv()` after each test so nothing leaks.
 */
export function stubEnv(key: string, value: string | undefined): Disposable {
  const previous = process.env[key];
  if (!originalEnv.has(key)) originalEnv.set(key, previous);
  setEnv(key, value);

  return {
    [Symbol.dispose]() {
      setEnv(key, previous);
    },
  };
}

/** Restores every variable `stubEnv` changed. */
export function restoreEnv(): void {
  for (const [key, value] of originalEnv) {
    setEnv(key, value);
  }
  originalEnv.clear();
}
