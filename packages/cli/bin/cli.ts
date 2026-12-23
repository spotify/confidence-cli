#!/usr/bin/env node

import '@spotify-confidence/core/prelude';

import { hideBin } from 'yargs/helpers';
import { buildCli } from '@commands/root.js';
import { flushTelemetry, trackCommandResult } from '@utils/index.js';

let failure: { error: unknown } | undefined;
try {
  await buildCli(hideBin(process.argv)).parseAsync();
} catch (error) {
  failure = { error };
  throw error;
} finally {
  trackCommandResult(failure);
  await flushTelemetry();
}
