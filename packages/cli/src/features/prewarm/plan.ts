import {
  BUNDLED_MODULE_PROFILES,
  resolveSdkProfile,
  type SdkProfile,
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

export type NeedsInputReason = 'no_telemetry' | 'ambiguous_attribution' | 'unknown_sdk';

export type Plan =
  | { status: 'ready'; profiles: string[]; candidates: Candidate[]; unsupported: Unsupported[] }
  | {
      status: 'needs_input';
      reason: NeedsInputReason;
      candidates: Candidate[];
      unknownSdks: string[];
      unsupported: Unsupported[];
    };

const PROFILE_NAME = /^[A-Z][A-Z0-9_]*$/u;

/**
 * Maps `--module-profile` and `--sdk` values to profiles. An SDK maps to the profile its
 * latest release (release candidates included) uses.
 */
export async function profilesFromFlags(flags: {
  moduleProfiles: string[];
  sdks: string[];
}): Promise<string[]> {
  const profiles = new Set<string>();
  for (const profile of flags.moduleProfiles) {
    if (!PROFILE_NAME.test(profile)) {
      throw new Error(
        `Invalid module profile "${profile}". Expected a name like OPENFEATURE_MT_1.`,
      );
    }
    profiles.add(profile);
  }
  const known = Object.entries(BUNDLED_MODULE_PROFILES.sdks);
  for (const sdk of flags.sdks) {
    const match = known.find(([, entry]) => entry.alias === sdk);
    if (!match) {
      throw new Error(
        `Unknown SDK "${sdk}". Known SDKs: ${known.map(([, e]) => e.alias).join(', ')}`,
      );
    }
    const outcome = await resolveSdkProfile(match[0]);
    if (outcome.status !== 'resolved') {
      throw new Error(`The latest ${sdk} release doesn't use module profiles.`);
    }
    profiles.add(outcome.profile);
  }
  return [...profiles];
}

/** Looks up the profile each SDK version in telemetry uses, at its release tag. */
export function resolveUsage(usage: SdkUsage[]): Promise<ResolvedUsage[]> {
  return Promise.all(
    usage.map(async (row) => ({
      ...row,
      outcome: await resolveSdkProfile(row.sdkId, row.version),
    })),
  );
}

/**
 * Suggests profiles from a client's telemetry. Telemetry is per client, not per credential,
 * so the plan is only ready when the credential is the client's only one, or every SDK
 * version the client runs needs the same profile. Anything else needs the user to choose.
 */
export function planFromUsage(usage: ResolvedUsage[], credentialCount: number): Plan {
  const total = usage.reduce((sum, row) => sum + row.rate, 0);
  const seen = new Map<string, { share: number; sdks: string[] }>();
  const unknownSdks: string[] = [];
  const unsupported: Unsupported[] = [];
  for (const row of usage) {
    const sdk = BUNDLED_MODULE_PROFILES.sdks[row.sdkId]?.alias ?? row.sdkId;
    const { outcome } = row;
    if (outcome.status === 'unknown') {
      unknownSdks.push(row.sdkId);
    } else if (outcome.status === 'unsupported') {
      unsupported.push({ sdk, version: outcome.version });
    } else {
      const entry = seen.get(outcome.profile) ?? { share: 0, sdks: [] };
      entry.share += total > 0 ? row.rate / total : 0;
      entry.sdks.push(row.version ? `${sdk} ${row.version}` : sdk);
      seen.set(outcome.profile, entry);
    }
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
    unknownSdks,
    unsupported,
  });
  if (unknownSdks.length > 0) return needsInput('unknown_sdk');
  if (seen.size === 0) return needsInput('no_telemetry');
  if (seen.size > 1 && credentialCount > 1) return needsInput('ambiguous_attribution');
  return { status: 'ready', profiles: [...seen.keys()], candidates, unsupported };
}

function aliasesOf(profile: string): string[] {
  return Object.values(BUNDLED_MODULE_PROFILES.sdks)
    .filter((entry) => entry.profile === profile)
    .map((entry) => entry.alias);
}
