import confirm from '@inquirer/confirm';
import type { Argv } from 'yargs';
import { authenticate, env, extractWorkspace, readCredentials } from '@spotify-confidence/core';
import { message, fail, warn } from '@output/print.js';
import { dryRunGuard } from '@utils/dry-run.js';

export const signupCommand = {
  command: 'signup',
  describe: 'Create a new Confidence account via browser',
  builder(yargs: Argv) {
    return yargs.option('force', {
      type: 'boolean',
      default: false,
      describe: 'Replace existing credentials without asking',
    });
  },
  async handler(argv: Record<string, unknown>) {
    const profile = argv.profile as string | undefined;

    if (dryRunGuard(argv, { action: 'signup', profile: profile ?? null })) return;

    const existing = readCredentials(profile)?.accessToken;
    if (existing && !argv.force) {
      const who = safeWorkspace(existing) ?? 'an existing account';
      if (!process.stdin.isTTY) {
        fail(`Already signed in as ${who}. Use --force to replace these credentials.`);
        return;
      }

      const confirmed = await confirm({
        message: `Already signed in as ${who}. Create a new account and replace these credentials?`,
        default: false,
      });

      if (!confirmed) {
        message('Aborted.');
        return;
      }
    }

    try {
      message('Opening browser to create your Confidence account...');
      const result = await authenticate({
        mode: 'signup',
        profile,
        onUrl: (url) => message(`If the browser did not open, visit:\n${url}`),
      });
      message(`Account created. Signed in as ${result.workspace ?? 'unknown'} (${result.region})`);
      if (env('CONFIDENCE_TOKEN')) {
        warn(
          'CONFIDENCE_TOKEN is set and overrides saved credentials. Unset it to use the new account.',
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-up failed';
      fail(`Sign-up failed: ${msg}`);
    }
  },
};

function safeWorkspace(token: string): string | undefined {
  try {
    return extractWorkspace(token);
  } catch {
    return undefined;
  }
}
