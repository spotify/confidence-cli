// Finds the native binary for this machine among the platform packages that
// @spotify-confidence/cli lists in optionalDependencies. Shared by install.cjs,
// cli-wrapper.cjs and the quickstart alias. Plain CommonJS: it runs on whatever
// Node npm uses, before anything else is installed.
'use strict';

const { spawnSync } = require('node:child_process');
const { readFileSync, realpathSync } = require('node:fs');
const { arch } = require('node:os');
const path = require('node:path');

const CLI_PACKAGE = '@spotify-confidence/cli';

/** Platform keys this release ships, as `<os>-<cpu>[-musl]`. */
const PLATFORMS = [
  'darwin-arm64',
  'darwin-x64',
  'linux-x64',
  'linux-arm64',
  'linux-x64-musl',
  'linux-arm64-musl',
  'win32-x64',
  'win32-arm64',
];

function isMusl() {
  // glibcVersionRuntime is missing from the report on musl (Alpine).
  const report =
    typeof process.report?.getReport === 'function' ? process.report.getReport() : null;
  return report != null && report.header?.glibcVersionRuntime === undefined;
}

function isRosetta() {
  const result = spawnSync('sysctl', ['-n', 'sysctl.proc_translated'], { encoding: 'utf8' });
  return result.stdout?.trim() === '1';
}

function platformKey() {
  const os = process.platform;
  // An x64 Node under Rosetta 2 on Apple Silicon: the arm64 binary runs natively.
  const cpu = os === 'darwin' && arch() === 'x64' && isRosetta() ? 'arm64' : arch();
  return `${os}-${cpu}${os === 'linux' && isMusl() ? '-musl' : ''}`;
}

function binaryName() {
  return process.platform === 'win32' ? 'confidence.exe' : 'confidence';
}

function platformPackage(key) {
  return `${CLI_PACKAGE}-${key}`;
}

/**
 * Path of the native binary in this machine's platform package. Throws with a
 * message for people when the platform isn't shipped or its package is missing.
 */
function resolveNativeBinary() {
  const key = platformKey();
  if (!PLATFORMS.includes(key)) {
    throw new Error(
      `Confidence CLI has no native binary for ${key}. Supported: ${PLATFORMS.join(', ')}.`,
    );
  }
  const pkg = platformPackage(key);
  const cliDir = realpathSync(path.join(__dirname));
  let manifest;
  try {
    // Resolve from this package so a copy nested in its own node_modules is found too.
    manifest = require.resolve(`${pkg}/package.json`, { paths: [cliDir] });
  } catch {
    throw new Error(
      `The native package ${pkg} is not installed. ` +
        'This happens with --omit=optional or a failed download: reinstall @spotify-confidence/cli to fetch it.',
    );
  }
  const expected = JSON.parse(readFileSync(path.join(cliDir, 'package.json'), 'utf8')).version;
  const found = JSON.parse(readFileSync(manifest, 'utf8')).version;
  if (found !== expected) {
    throw new Error(
      `${pkg} is version ${found}, but @spotify-confidence/cli is ${expected}. Reinstall to fix it.`,
    );
  }
  return path.join(path.dirname(manifest), binaryName());
}

module.exports = { PLATFORMS, platformKey, platformPackage, resolveNativeBinary };
