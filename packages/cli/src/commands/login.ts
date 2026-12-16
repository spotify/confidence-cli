import type { Argv } from 'yargs';
import { deviceLogin } from '@features/login/index.js';
import { dryRunGuard } from '@utils/dry-run.js';

export function withDeviceOptions(yargs: Argv) {
  return yargs
    .option('browser', {
      type: 'boolean',
      describe:
        'Open the verification link in a local browser (use --no-browser over SSH or in a container)',
    })
    .option('wait', {
      type: 'boolean',
      default: true,
      describe:
        'Wait for approval. --no-wait prints the verification link and exits; finish with --finish (for agents)',
    })
    .option('finish', {
      type: 'boolean',
      default: false,
      describe: 'Finish a --no-wait sign-in after approving in the browser',
    });
}

export const loginCommand = {
  command: 'login',
  describe: 'Sign in to Confidence from any phone or browser',
  builder: withDeviceOptions,
  async handler(argv: Record<string, unknown>) {
    if (dryRunGuard(argv, { action: 'login', mode: 'device', profile: argv.profile ?? null }))
      return;
    await deviceLogin(argv);
  },
};
