import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { binaryName, platformKey } from '../npm/platform.cjs';

/** npm platform key (`process.platform-arch[-musl]`) → Bun compile target. */
export const TARGETS = {
  'darwin-arm64': 'bun-darwin-arm64',
  'darwin-x64': 'bun-darwin-x64',
  'linux-x64': 'bun-linux-x64',
  'linux-arm64': 'bun-linux-arm64',
  'linux-x64-musl': 'bun-linux-x64-musl',
  'linux-arm64-musl': 'bun-linux-arm64-musl',
  'win32-x64': 'bun-windows-x64',
  'win32-arm64': 'bun-windows-arm64',
} as const satisfies Record<string, Bun.Build.CompileTarget>;

const NATIVE = join(import.meta.dir, '../dist/native');

/** Where `compile.ts` puts this machine's binary. */
export const HOST_BINARY = join(NATIVE, binaryName(`${process.platform}-${process.arch}`));

/** Where `compile.ts --all` puts a release platform's binary. */
export const releaseBinary = (key: string) => join(NATIVE, key, binaryName(key));

/** The compiled binaries to package: every release platform, or only this machine's build. */
export function compiledBinaries(host = false): { key: string; binary: string }[] {
  const binaries = host
    ? [{ key: platformKey(), binary: HOST_BINARY }]
    : Object.keys(TARGETS).map((key) => ({ key, binary: releaseBinary(key) }));
  for (const { binary } of binaries) {
    if (!existsSync(binary)) {
      const command = `bun scripts/compile.ts${host ? '' : ' --all'}`;
      throw new Error(`Missing ${binary}: run \`${command}\` first.`);
    }
  }
  return binaries;
}
