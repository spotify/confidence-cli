import { buildCli } from '@commands/root.js';

export function runCli(args: string[]) {
  return buildCli(args).parseAsync();
}
