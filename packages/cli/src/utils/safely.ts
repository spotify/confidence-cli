import { markFailedWithError } from '@output/index.js';

export function safely(
  fn: (argv: Record<string, unknown>) => Promise<void>,
): (argv: Record<string, unknown>) => Promise<void> {
  return async (argv) => {
    try {
      await fn(argv);
    } catch (err) {
      markFailedWithError((err as Error).message);
    }
  };
}
