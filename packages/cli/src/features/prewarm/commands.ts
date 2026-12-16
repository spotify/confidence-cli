import { prewarm, readPrewarmOptions } from './prewarm.js';

export async function prewarmCmd(argv: Record<string, unknown>): Promise<void> {
  await prewarm(argv, readPrewarmOptions(argv));
}
