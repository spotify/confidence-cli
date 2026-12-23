// Compiles the CLI, quickstart wizard included, into a standalone executable with the Bun runtime inside.
// Builds from source: core, shared-kernel and quickstart are bundled in.
//
//   bun scripts/compile.ts                                  # this machine
//   bun scripts/compile.ts --target=bun-linux-x64 --outfile=dist/native/linux-x64/confidence
//   bun scripts/compile.ts --all                           # every release platform, into dist/native/<platform>/
import { join } from 'node:path';
import { parseArgs } from 'node:util';

import { binaryName } from '../npm/platform.cjs';
import { TARGETS } from './targets.js';

const CLI_DIR = join(import.meta.dir, '..');
const DEFAULT_OUTFILE = join(
  CLI_DIR,
  'dist/native',
  binaryName(`${process.platform}-${process.arch}`),
);

const { values } = parseArgs({
  options: {
    target: { type: 'string' },
    outfile: { type: 'string', default: DEFAULT_OUTFILE },
    all: { type: 'boolean', default: false },
  },
});

async function compile(target: string | undefined, outfile: string): Promise<void> {
  const result = await Bun.build({
    entrypoints: [join(import.meta.dir, '../bin/cli.ts')],
    compile: {
      ...(target ? { target: target as Bun.Build.CompileTarget } : {}),
      outfile,
      // A .env or bunfig.toml in the user's project must not change how the CLI itself runs.
      autoloadDotenv: false,
      autoloadBunfig: false,
      // Leaves out Bun's own command-line tools (install, test, run...), which the CLI never uses:
      // about 80 MB instead of 148 MB. It also means the binary can't act as `bun` (BUN_BE_BUN).
      trim: true,
    },
    // Telemetry reports an error's class name, which minifying would shorten to a random letter.
    minify: { whitespace: true, syntax: true, identifiers: true, keepNames: true },
    // Embedded zstd-compressed sourcemap so stack traces resolve to original .ts lines.
    sourcemap: 'linked',
    // Precompiled bytecode roughly halves start-up. ESM keeps top-level await working (bytecode defaults to CJS).
    bytecode: true,
    format: 'esm',
    define: {
      // React and Ink pick their production builds from this; Bun would otherwise inline "development".
      'process.env.NODE_ENV': JSON.stringify('production'),
    },
    plugins: [
      {
        // Ink imports react-devtools-core statically but only uses it when DEV=true.
        name: 'stub-react-devtools',
        setup(build) {
          build.onResolve({ filter: /^react-devtools-core$/ }, () => ({
            path: 'react-devtools-core',
            namespace: 'stub',
          }));
          build.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
            contents: 'export default { initialize() {}, connectToDevTools() {} };',
            loader: 'js',
          }));
        },
      },
    ],
  });

  if (!result.success) {
    for (const log of result.logs) console.error(log);
    process.exit(1);
  }
  console.log(`Compiled ${outfile}`);
  if (isDarwinTarget(target)) await codesign(outfile);
}

/**
 * Re-signs a macOS binary with Bun's recommended JIT entitlements. Cross-compiled darwin binaries
 * come out with an invalid signature, which macOS refuses to run. Ad hoc (`-`) unless
 * MACOS_SIGN_IDENTITY names a Developer ID.
 */
async function codesign(file: string): Promise<void> {
  if (process.platform !== 'darwin') {
    console.warn(`Not signing ${file}: macOS binaries can only be signed on macOS.`);
    return;
  }
  const identity = process.env.MACOS_SIGN_IDENTITY || '-';
  const entitlements = join(import.meta.dir, 'entitlements.plist');
  // Notarization needs the hardened runtime and a secure timestamp; the JIT entitlements keep Bun
  // working under it. Ad hoc signatures (local builds) can't be timestamped.
  const release = identity === '-' ? [] : ['--options', 'runtime', '--timestamp'];
  const proc = Bun.spawn(
    ['codesign', '--force', '--sign', identity, '--entitlements', entitlements, ...release, file],
    { stderr: 'inherit' },
  );
  if ((await proc.exited) !== 0) throw new Error(`codesign failed for ${file}`);
  console.log(`Signed ${file} (${identity === '-' ? 'ad hoc' : identity})`);
}

const isDarwinTarget = (target: string | undefined) =>
  target ? target.startsWith('bun-darwin') : process.platform === 'darwin';

if (values.all) {
  for (const [key, target] of Object.entries(TARGETS)) {
    const outfile = join(CLI_DIR, 'dist/native', key, binaryName(key));
    await compile(target, outfile);
  }
} else {
  await compile(values.target, values.outfile);
}
