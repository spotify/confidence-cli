// Compiles the CLI, quickstart wizard included, into a standalone executable with the Bun runtime inside.
// Builds from source: core, shared-kernel and quickstart are bundled in.
//
//   bun scripts/compile.ts                                  # this machine
//   bun scripts/compile.ts --target=bun-linux-x64 --outfile=dist/native/linux-x64/confidence
//   bun scripts/compile.ts --all                           # every release platform, into dist/native/<platform>/
import { join } from 'node:path';
import { parseArgs } from 'node:util';

import { TARGETS, binaryName, type PlatformKey } from './targets.ts';

const { values } = parseArgs({
  options: {
    target: { type: 'string' },
    outfile: { type: 'string', default: 'dist/native/confidence' },
    all: { type: 'boolean', default: false },
  },
});

const { version } = (await Bun.file(new URL('../package.json', import.meta.url)).json()) as {
  version: string;
};

async function compile(target: string | undefined, outfile: string): Promise<void> {
  const result = await Bun.build({
    entrypoints: [new URL('../bin/cli.ts', import.meta.url).pathname],
    compile: {
      ...(target ? { target: target as Bun.Build.CompileTarget } : {}),
      outfile,
      // A .env or bunfig.toml in the user's project must not change how the CLI itself runs.
      autoloadDotenv: false,
      autoloadBunfig: false,
    },
    minify: true,
    // Precompiled bytecode roughly halves start-up. ESM keeps top-level await working (bytecode defaults to CJS).
    bytecode: true,
    format: 'esm',
    define: {
      __CLI_VERSION__: JSON.stringify(version),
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
}

if (values.all) {
  for (const [key, target] of Object.entries(TARGETS) as [PlatformKey, string][]) {
    await compile(target, join('dist/native', key, binaryName(key)));
  }
} else {
  await compile(values.target, values.outfile);
}
