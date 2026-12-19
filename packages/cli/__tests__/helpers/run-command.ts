import { buildCli } from '#commands/root.js';
import { runTracked } from '#utils/telemetry.js';

export async function runCli(args: string[]): Promise<string> {
  let output = '';
  await runTracked(() =>
    buildCli(args)
      .fail((msg, err) => {
        output = msg ?? err?.message ?? '';
        process.exitCode = 1;
      })
      .parseAsync(args, {}, (_err, _argv, text) => {
        output ||= text;
      }),
  );
  return output;
}
