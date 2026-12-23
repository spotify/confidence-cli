import { it, expect } from 'bun:test';
import { prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { captureOutput } from './capture.js';

/** Asserts each command invocation refuses to run without stored credentials. */
export function itRequiresLogin(run: (args: string[]) => unknown, invocations: string[][]) {
  it.each(invocations.map((args) => [args.slice(0, 3).join(' '), args] as const))(
    '%s fails when not logged in',
    async (_name, args) => {
      using _auth = prepareAuthTokens('none');
      using output = captureOutput();

      await run(args);

      expect(output.stderr).toContain('Not logged in');
      expect(process.exitCode).toBe(1);
    },
  );
}
