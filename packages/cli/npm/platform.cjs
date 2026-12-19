'use strict';

const path = require('node:path');

function platformKey() {
  // Match npm's CPU selection even for an x64 Node running under Rosetta.
  const musl =
    process.platform === 'linux' && !process.report.getReport().header.glibcVersionRuntime;
  return `${process.platform}-${process.arch}${musl ? '-musl' : ''}`;
}

function binaryName(key) {
  return key.startsWith('win32-') ? 'confidence.exe' : 'confidence';
}

function resolveNativeBinary() {
  const { name, optionalDependencies } = require('./package.json');
  const key = platformKey();
  const pkg = `${name}-${key}`;
  const expected = optionalDependencies[pkg];
  if (!expected) {
    const supported = Object.keys(optionalDependencies).map((id) => id.slice(name.length + 1));
    throw new Error(
      `Confidence CLI has no native binary for ${key}. Supported: ${supported.join(', ')}.`,
    );
  }
  let manifest;
  try {
    manifest = require.resolve(`${pkg}/package.json`);
  } catch {
    throw new Error(
      `The native package ${pkg} is not installed. ` +
        `This happens with --omit=optional or a failed download: reinstall ${name} to fetch it.`,
    );
  }
  const found = require(manifest).version;
  if (found !== expected) {
    throw new Error(
      `${pkg} is version ${found}, but ${name} requires ${expected}. Reinstall to fix it.`,
    );
  }
  return path.join(path.dirname(manifest), binaryName(key));
}

module.exports = { binaryName, platformKey, resolveNativeBinary };
