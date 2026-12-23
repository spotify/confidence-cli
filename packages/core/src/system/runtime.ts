/** In a compiled binary, process.execPath points to Confidence rather than Bun. */
export function isStandaloneBinary(): boolean {
  return Bun.isStandaloneExecutable;
}
