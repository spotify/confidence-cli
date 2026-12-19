'use strict';

const { chmodSync, copyFileSync, linkSync, renameSync, rmSync } = require('node:fs');
const path = require('node:path');
const { resolveNativeBinary } = require('./platform.cjs');

// Windows cmd-shim records the Node interpreter before postinstall. Only POSIX
// symlinks can switch to the native binary without invalidating the launcher.
if (process.platform !== 'win32') {
  const dest = path.join(__dirname, require('./package.json').bin.confidence);
  const staged = `${dest}.${process.pid}`;
  try {
    const src = resolveNativeBinary();
    try {
      linkSync(src, staged);
    } catch {
      copyFileSync(src, staged);
    }
    chmodSync(staged, 0o755);
    renameSync(staged, dest);
  } catch (err) {
    console.error(`[@spotify-confidence/cli] Keeping Node launcher: ${err.message}`);
  } finally {
    // Renaming two links to the same inode is a no-op on npm rebuild.
    rmSync(staged, { force: true });
  }
}
