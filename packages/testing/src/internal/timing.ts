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

/**
 * Retry a read-only check until it succeeds, preserving the last failure on timeout.
 * Bun assertions throw plain Errors, as do some asynchronous readiness checks.
 */
export async function waitFor<T>(
  fn: () => T | Promise<T>,
  { timeout = 5000, interval = 10 } = {},
): Promise<T> {
  const deadline = Date.now() + timeout;
  for (;;) {
    try {
      return await fn();
    } catch (error) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) throw error;
      await delay(Math.min(interval, remaining));
    }
  }
}
