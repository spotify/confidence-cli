/**
 * Whether this process is the compiled `confidence` binary (`bun build --compile`), as opposed
 * to Bun running the TypeScript source (`bun run try`, `bun test`).
 * A function, not a constant, so tests can mock it: `Bun.isStandaloneExecutable` can't be redefined.
 */
export function isStandaloneBinary(): boolean {
  return Bun.isStandaloneExecutable;
}
