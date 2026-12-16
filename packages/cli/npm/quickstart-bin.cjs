#!/usr/bin/env node
// `confidence-quickstart [options]` is `confidence quickstart [options]`.
// @spotify-confidence/quickstart is a thin alias that depends on the CLI.
'use strict';

const path = require('node:path');

const cliDir = path.dirname(require.resolve('@spotify-confidence/cli/package.json'));
require(path.join(cliDir, 'cli-wrapper.cjs')).run(['quickstart', ...process.argv.slice(2)]);
