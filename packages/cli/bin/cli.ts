#!/usr/bin/env node

import '@spotify-confidence/core/prelude';

import { hideBin } from 'yargs/helpers';
import { buildCli } from '@commands/root.js';
import { withCommandTelemetry } from '@utils/index.js';

await withCommandTelemetry(() => buildCli(hideBin(process.argv)).parseAsync());
