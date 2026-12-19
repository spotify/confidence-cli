#!/usr/bin/env bun

import '@spotify-confidence/core/prelude';

import { hideBin } from 'yargs/helpers';
import { buildCli } from '#commands/root.js';
import { flushTelemetry } from '#utils/index.js';

try {
  await buildCli(hideBin(process.argv)).parseAsync();
} finally {
  await flushTelemetry();
}
