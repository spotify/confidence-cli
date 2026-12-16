import { createRequire } from 'node:module';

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
} as const;

export type PlatformKey = keyof typeof TARGETS;

export function binaryName(key: PlatformKey): string {
  return key.startsWith('win32') ? 'confidence.exe' : 'confidence';
}

// The installer's own list must match, or npm installs would miss a platform.
const { PLATFORMS } = createRequire(import.meta.url)('../npm/platform.cjs') as {
  PLATFORMS: string[];
};
if (PLATFORMS.join() !== Object.keys(TARGETS).join()) {
  throw new Error(
    `npm/platform.cjs PLATFORMS (${PLATFORMS.join()}) differ from scripts/targets.ts`,
  );
}
