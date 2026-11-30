import { execFile } from '../exec/exec.js';
import { extractVersion, isAtLeast } from '../utils/semver.js';

export type CliRequirement = {
  bin: string;
  versionArgs: string[];
  minVersion: number[];
  notFoundMessage: string;
  /** Receives the minimum version and the raw `--version` output. */
  outdatedMessage: (min: string, found: string) => string;
};

/** Throws a user-facing error unless the IDE CLI is on PATH and at least `minVersion`. */
export async function checkCli(req: CliRequirement): Promise<void> {
  let stdout: string;
  try {
    ({ stdout } = await execFile(req.bin, req.versionArgs));
  } catch {
    throw new Error(req.notFoundMessage);
  }

  const version = extractVersion(stdout);
  if (!version || !isAtLeast(version, req.minVersion)) {
    throw new Error(req.outdatedMessage(req.minVersion.join('.'), stdout.trim()));
  }
}
