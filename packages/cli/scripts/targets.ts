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
