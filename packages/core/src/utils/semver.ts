const SEMVER_PATTERN = /(\d+\.\d+\.\d+)/;

export function extractVersionString(raw: string): string | null {
  return SEMVER_PATTERN.exec(raw)?.[1] ?? null;
}

export function extractVersion(raw: string): number[] | null {
  const version = extractVersionString(raw);
  return version ? parseVersion(version) : null;
}

function parseVersion(version: string): number[] {
  return version.split('.').map(Number);
}

function compareVersions(a: number[], b: number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function isAtLeast(current: number[], minimum: number[]): boolean {
  return compareVersions(current, minimum) >= 0;
}

export function isNewerVersion(latest: string, current: string): boolean {
  return compareVersions(parseVersion(latest), parseVersion(current)) > 0;
}
