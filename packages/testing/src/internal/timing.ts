export const DEFAULT_TIMEOUT = 15_000;

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Calls `attempt` with exponential backoff until it returns a value other
 * than `undefined`, or `timeout` elapses (then resolves `undefined`).
 */
export async function pollUntil<T>(
  attempt: () => T | undefined | Promise<T | undefined>,
  { timeout = DEFAULT_TIMEOUT, initial = 25, max = 200 } = {},
): Promise<T | undefined> {
  const deadline = Date.now() + timeout;
  let backoff = initial;

  while (Date.now() < deadline) {
    const result = await attempt();
    if (result !== undefined) return result;

    await delay(backoff);
    backoff = Math.min(backoff * 2, max);
  }
  return undefined;
}

/** Re-runs the assertion `fn` until it stops throwing an `AssertionError`, or `timeout` elapses. */
export async function waitFor(
  fn: () => void,
  { timeout = 5000, interval = 10 } = {},
): Promise<void> {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    try {
      fn();
      return;
    } catch (error) {
      if (!isAssertionError(error)) throw error;
      await delay(interval);
    }
  }
  fn();
}

function isAssertionError(e: unknown) {
  return e instanceof Error && e.name === 'AssertionError';
}
