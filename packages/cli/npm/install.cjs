// postinstall: puts this machine's native binary at bin/confidence.exe, the
// path package.json's bin points to, so `confidence` runs it directly with no
// Node process in between. If anything is missing, the stub stays and
// cli-wrapper.cjs remains a fallback.
'use strict';

const { chmodSync, copyFileSync, linkSync, statSync, unlinkSync } = require('node:fs');
const path = require('node:path');
const { resolveNativeBinary } = require('./platform.cjs');

// The .exe name and shebang-less stub make npm's Windows cmd-shim exec the file
// directly; macOS and Linux ignore the extension.
const DEST = path.join(__dirname, 'bin', 'confidence.exe');
const STUB_MAX_BYTES = 4096;

function place(src) {
  if (statSync(DEST, { throwIfNoEntry: false })) unlinkSync(DEST);
  try {
    // A hard link takes no extra disk space; both paths are under node_modules.
    linkSync(src, DEST);
  } catch {
    copyFileSync(src, DEST);
  }
  if (process.platform !== 'win32') chmodSync(DEST, 0o755);
}

function main() {
  let src;
  try {
    src = resolveNativeBinary();
  } catch (err) {
    // Not fatal: `confidence` explains the problem when it runs.
    console.error(`[@spotify-confidence/cli] ${err.message}`);
    return;
  }
  const current = statSync(DEST, { throwIfNoEntry: false });
  if (current && current.size > STUB_MAX_BYTES && current.size === statSync(src).size) return;
  try {
    place(src);
  } catch (err) {
    console.error(`[@spotify-confidence/cli] Could not place the native binary: ${err.message}`);
    console.error(`  Fallback: node ${path.join(__dirname, 'cli-wrapper.cjs')}`);
    process.exitCode = 1;
  }
}

main();
