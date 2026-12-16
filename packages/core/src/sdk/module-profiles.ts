import { RESOLVER_RAW_BASE_URL, RESOLVER_TAGS_API_URL } from '@spotify-confidence/shared-kernel';
import { isRecord } from '../utils/guards.js';
import bundled from './module-profiles.json' with { type: 'json' };

const SUPPORTED_VERSION = 1;
const FETCH_TIMEOUT_MS = 5_000;
const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-rc(\d+))?$/u;

export type ModuleProfiles = {
  version: number;
  profiles: Record<string, { description: string }>;
  sdks: Record<string, { alias: string; profile: string; tagPrefix?: string }>;
};

/**
 * Which profile an SDK version uses. `resolved` was read from the manifest at that release
 * tag. `unverified` is the bundled copy's guess, used when the release couldn't be checked
 * (GitHub unreachable, version not among the tags, or a tag from before the manifest), so
 * an older version may really use another profile or none. `unsupported` means the
 * release's manifest doesn't list the SDK.
 */
export type SdkProfile =
  | { status: 'resolved'; profile: string; version: string }
  | { status: 'unverified'; profile: string; version?: string; reason: UnverifiedReason }
  | { status: 'unsupported'; version: string }
  | { status: 'unknown' };

export type UnverifiedReason = 'github_unavailable' | 'unknown_version' | 'no_manifest';

export type ProfileResolver = (sdkId: string, version?: string) => Promise<SdkProfile>;

/** Returns the manifest when it has a shape this CLI understands, otherwise undefined. */
export function parseModuleProfiles(value: unknown): ModuleProfiles | undefined {
  if (!isRecord(value) || value.version !== SUPPORTED_VERSION) return undefined;
  const { profiles, sdks } = value;
  if (!isRecord(profiles) || !isRecord(sdks)) return undefined;
  const profilesOk = Object.values(profiles).every(
    (p) => isRecord(p) && typeof p.description === 'string',
  );
  const sdksOk = Object.values(sdks).every(
    (s) =>
      isRecord(s) &&
      typeof s.alias === 'string' &&
      typeof s.profile === 'string' &&
      (s.tagPrefix === undefined || typeof s.tagPrefix === 'string') &&
      s.profile in profiles,
  );
  return profilesOk && sdksOk ? (value as ModuleProfiles) : undefined;
}

/** The CLI's copy of the manifest: the SDK index (aliases, tag prefixes) and the fallback mapping. */
export const BUNDLED_MODULE_PROFILES = parseModuleProfiles(bundled) as ModuleProfiles;

/**
 * Creates a resolver that finds the profile an SDK uses at `version`, or at its latest
 * release (release candidates included) when no version is given. It reads the manifest at
 * that release tag, so unreleased changes on the default branch never affect the answer.
 * Each SDK's tag list is fetched once per resolver; create one per command run.
 */
export function createProfileResolver(): ProfileResolver {
  const tags = new Map<string, Promise<string[] | undefined>>();
  const versionsOf = (prefix: string) => {
    let cached = tags.get(prefix);
    if (!cached) {
      cached = releasedVersions(prefix);
      tags.set(prefix, cached);
    }
    return cached;
  };

  return async (sdkId, version) => {
    const entry = BUNDLED_MODULE_PROFILES.sdks[sdkId];
    if (!entry?.tagPrefix) return { status: 'unknown' };
    const guess = (reason: UnverifiedReason, at = version): SdkProfile => ({
      status: 'unverified',
      profile: entry.profile,
      reason,
      ...(at ? { version: at } : {}),
    });

    const versions = await versionsOf(entry.tagPrefix);
    if (!versions) return guess('github_unavailable');
    const target = version ?? latest(versions);
    if (!target || !versions.includes(target)) return guess('unknown_version');

    const manifest = await manifestAt(`${entry.tagPrefix}${target}`);
    if (!manifest) return guess('no_manifest', target);
    const tagged = manifest.sdks[sdkId];
    return tagged
      ? { status: 'resolved', profile: tagged.profile, version: target }
      : { status: 'unsupported', version: target };
  };
}

/** Versions released under `prefix`, or undefined when GitHub can't be reached. */
async function releasedVersions(prefix: string): Promise<string[] | undefined> {
  try {
    const res = await fetch(`${RESOLVER_TAGS_API_URL}/${prefix}`, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return undefined;
    const refs: unknown = await res.json();
    if (!Array.isArray(refs)) return undefined;
    return refs
      .map((r) => (isRecord(r) && typeof r.ref === 'string' ? r.ref : ''))
      .map((ref) => ref.slice(`refs/tags/${prefix}`.length))
      .filter((v) => VERSION.test(v));
  } catch {
    return undefined;
  }
}

/** The manifest at `tag`, or undefined when the tag has none (or it can't be read). */
async function manifestAt(tag: string): Promise<ModuleProfiles | undefined> {
  try {
    const res = await fetch(`${RESOLVER_RAW_BASE_URL}/refs/tags/${tag}/module-profiles.json`, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    return res.ok ? parseModuleProfiles(await res.json()) : undefined;
  } catch {
    return undefined;
  }
}

/** Highest version; a release outranks its own release candidates. */
export function latest(versions: string[]): string | undefined {
  return [...versions].sort(compareVersions).at(-1);
}

function compareVersions(a: string, b: string): number {
  const rank = (v: string) => {
    const [, major, minor, patch, rc] = VERSION.exec(v) ?? [];
    return [major, minor, patch, rc ?? Infinity].map(Number);
  };
  const [ra, rb] = [rank(a), rank(b)];
  for (let i = 0; i < ra.length; i++) {
    if (ra[i] !== rb[i]) return ra[i] - rb[i];
  }
  return 0;
}
