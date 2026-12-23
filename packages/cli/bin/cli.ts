#!/usr/bin/env node

import '@spotify-confidence/core/prelude';

import { hideBin } from 'yargs/helpers';
import { buildCli } from '@commands/root.js';
import { runTracked } from '@utils/index.js';

await runTracked(() => buildCli(hideBin(process.argv)).parseAsync()).catch(() => {
  // yargs has already printed the error.
  process.exitCode = 1;
});
