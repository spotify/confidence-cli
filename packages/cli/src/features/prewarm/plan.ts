import {
  BUNDLED_MODULE_PROFILES,
  type ProfileResolver,
  type SdkProfile,
  type UnverifiedReason,
} from '@spotify-confidence/core';

/** A client's resolve rate for one SDK version, as reported by insights telemetry. */
export type SdkUsage = { sdkId: string; version?: string; rate: number };

export type ResolvedUsage = SdkUsage & { outcome: SdkProfile };

export type Candidate = {
  profile: string;
  description: string;
  /** SDKs that use this profile: `alias version` when seen in telemetry, else the alias. */
  sdks: string[];
  /** Share of the client's resolves, when telemetry saw this profile. */
  share?: number;
  suggested: boolean;
};

/** An SDK version telemetry saw that doesn't use module profiles. */
export type Unsupported = { sdk: string; version: string };

/** An SDK version whose profile is the bundled copy's guess, not read from its release. */
export type Unverified = { sdk: string; version?: string; reason: UnverifiedReason };

export type NeedsInputReason =
  'no_telemetry' | 'ambiguous_attribution' | 'unknown_sdk' | 'unverified_sdk';

type Notes = { unknownSdks: string[]; unsupported: Unsupported[]; unverified: Unverified[] };

export type Plan =
  | ({ status: 'ready'; profiles: string[]; candidates: Candidate[] } & Notes)
  | ({ status: 'needs_input'; reason: NeedsInputReason; candidates: Candidate[] } & Notes);

const PROFILE_NAME = /^[A-Z][A-Z0-9_]*$/u;

/** Checks `--module-profile` and `--sdk` values without any network calls. */
export function validateFlags(flags: { moduleProfiles: string[]; sdks: string[] }): void {
  for (const profile of flags.moduleProfiles) {
    if (!PROFILE_NAME.test(profile)) {
      throw new Error(
        `Invalid module profile "${profile}". Expected a name like OPENFEATURE_MT_1.`,
      );
    }
  }
  const aliases = Object.values(BUNDLED_MODULE_PROFILES.sdks).map((entry) => entry.alias);
  for (const sdk of flags.sdks) {
    if (!aliases.includes(sdk)) {
      throw new Error(`Unknown SDK "${sdk}". Known SDKs: ${aliases.join(', ')}`);
    }
  }
}

/**
 * Maps validated `--module-profile` and `--sdk` values to profiles. An SDK maps to the
 * profile its latest release (release candidates included) uses. When that release can't
 * be checked, the bundled guess is used, since the user picked the SDK, and reported in
 * `unverified`.
 */
export async function profilesFromFlags(
  resolve: ProfileResolver,
  flags: { moduleProfiles: string[]; sdks: string[] },
): Promise<{ profiles: string[]; unverified: Unverified[] }> {
  const profiles = new Set(flags.moduleProfiles);
  const unverified: Unverified[] = [];
  const sdks = Object.entries(BUNDLED_MODULE_PROFILES.sdks);
  for (const sdk of flags.sdks) {
    const sdkId = sdks.find(([, entry]) => entry.alias === sdk)?.[0] ?? sdk;
    const outcome = await resolve(sdkId);
    if (outcome.status === 'unsupported' || outcome.status === 'unknown') {
      throw new Error(`The latest ${sdk} release doesn't use module profiles.`);
    }
    if (outcome.status === 'unverified') {
      unverified.push({ sdk, version: outcome.version, reason: outcome.reason });
    }
    profiles.add(outcome.profile);
  }
  return { profiles: [...profiles], unverified };
}

/** Looks up the profile each SDK version in telemetry uses, at its release tag. */
export function resolveUsage(
  resolve: ProfileResolver,
  usage: SdkUsage[],
): Promise<ResolvedUsage[]> {
  return Promise.all(
    usage.map(async (row) => ({ ...row, outcome: await resolve(row.sdkId, row.version) })),
  );
}

/**
 * Suggests profiles from a client's telemetry. Telemetry is per client, not per credential,
 * so the plan is only ready when every SDK version's profile was read from its release and
 * the credential is the client's only one, or every SDK version needs the same profile.
 * Unknown SDKs only need the user when no known SDK suggests anything.
 */
export function planFromUsage(usage: ResolvedUsage[], credentialCount: number): Plan {
  const total = usage.reduce((sum, row) => sum + row.rate, 0);
  const seen = new Map<string, { share: number; sdks: string[] }>();
  const notes: Notes = { unknownSdks: [], unsupported: [], unverified: [] };
  for (const row of usage) {
    const sdk = BUNDLED_MODULE_PROFILES.sdks[row.sdkId]?.alias ?? row.sdkId;
    const { outcome } = row;
    if (outcome.status === 'unknown') {
      notes.unknownSdks.push(row.sdkId);
      continue;
    }
    if (outcome.status === 'unsupported') {
      notes.unsupported.push({ sdk, version: outcome.version });
      continue;
    }
    if (outcome.status === 'unverified') {
      notes.unverified.push({ sdk, version: row.version, reason: outcome.reason });
    }
    const entry = seen.get(outcome.profile) ?? { share: 0, sdks: [] };
    entry.share += total > 0 ? row.rate / total : 0;
    entry.sdks.push(row.version ? `${sdk} ${row.version}` : sdk);
    seen.set(outcome.profile, entry);
  }

  const descriptions = BUNDLED_MODULE_PROFILES.profiles;
  const names = new Set([...Object.keys(descriptions), ...seen.keys()]);
  const candidates = [...names]
    .map((profile): Candidate => {
      const description = descriptions[profile]?.description ?? '';
      const entry = seen.get(profile);
      return entry
        ? { profile, description, sdks: entry.sdks, share: entry.share, suggested: true }
        : { profile, description, sdks: aliasesOf(profile), suggested: false };
    })
    .sort((a, b) => (b.share ?? -1) - (a.share ?? -1));

  const needsInput = (reason: NeedsInputReason): Plan => ({
    status: 'needs_input',
    reason,
    candidates,
    ...notes,
  });
  if (seen.size === 0)
    return needsInput(notes.unknownSdks.length > 0 ? 'unknown_sdk' : 'no_telemetry');
  if (notes.unverified.length > 0) return needsInput('unverified_sdk');
  if (seen.size > 1 && credentialCount > 1) return needsInput('ambiguous_attribution');
  return { status: 'ready', profiles: [...seen.keys()], candidates, ...notes };
}

function aliasesOf(profile: string): string[] {
  return Object.values(BUNDLED_MODULE_PROFILES.sdks)
    .filter((entry) => entry.profile === profile)
    .map((entry) => entry.alias);
}
