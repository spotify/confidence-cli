import { MODULE_PROFILES_URL } from '@spotify-confidence/shared-kernel';
import { isRecord } from '../utils/guards.js';
import bundled from './module-profiles.json' with { type: 'json' };

const SUPPORTED_VERSION = 1;
const FETCH_TIMEOUT_MS = 2_000;

export type ModuleProfiles = {
  version: number;
  profiles: Record<string, { description: string }>;
  sdks: Record<string, { alias: string; profile: string }>;
};

export type ModuleProfilesSource = 'remote' | 'bundled';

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
      s.profile in profiles,
  );
  return profilesOk && sdksOk ? (value as ModuleProfiles) : undefined;
}

export const BUNDLED_MODULE_PROFILES = parseModuleProfiles(bundled) as ModuleProfiles;

/**
 * Loads the manifest from the resolver repo, falling back to the copy bundled with the CLI
 * when it is unreachable, not published yet, or in a format this CLI doesn't know.
 */
export async function loadModuleProfiles(): Promise<{
  manifest: ModuleProfiles;
  source: ModuleProfilesSource;
}> {
  try {
    const res = await fetch(MODULE_PROFILES_URL, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    const manifest = res.ok ? parseModuleProfiles(await res.json()) : undefined;
    if (manifest) return { manifest, source: 'remote' };
  } catch {
    // Offline or invalid JSON: the bundled copy is good enough.
  }
  return { manifest: BUNDLED_MODULE_PROFILES, source: 'bundled' };
}
