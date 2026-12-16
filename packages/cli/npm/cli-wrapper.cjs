#!/usr/bin/env node
// Fallback launcher for when postinstall didn't run (--ignore-scripts or some
// pnpm setups): finds the native binary and runs it, at the cost of one Node
// process. `node cli-wrapper.cjs <args>` behaves like `confidence <args>`.
'use strict';

const { spawnSync } = require('node:child_process');
const { constants } = require('node:os');
const { resolveNativeBinary } = require('./platform.cjs');

/** Runs the native binary with `args` and exits with its status. */
function run(args) {
  let binary;
  try {
    binary = resolveNativeBinary();
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
  const result = spawnSync(binary, args, { stdio: 'inherit' });
  if (result.error) {
    console.error(`Could not run ${binary}: ${result.error.message}`);
    process.exit(1);
  }
  if (result.signal) {
    // Exit like the child did, so shells and CI see the signal.
    process.exit(128 + (constants.signals[result.signal] ?? 1));
  }
  process.exit(result.status ?? 1);
}

module.exports = { run };

if (require.main === module) run(process.argv.slice(2));
