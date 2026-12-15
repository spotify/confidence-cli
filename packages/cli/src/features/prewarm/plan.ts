import type { ModuleProfiles } from '@spotify-confidence/core';

/** Resolve rate per `sdk_id` metric label, as reported by insights telemetry. */
export type SdkUsage = Record<string, number>;

export type Candidate = {
  profile: string;
  description: string;
  /** SDK aliases that use this profile, or raw `sdk_id`s seen in telemetry. */
  sdks: string[];
  /** Share of the client's resolves, when telemetry saw this profile. */
  share?: number;
  suggested: boolean;
};

export type NeedsInputReason = 'no_telemetry' | 'ambiguous_attribution' | 'unknown_sdk';

export type Plan =
  | { status: 'ready'; profiles: string[]; candidates: Candidate[] }
  | {
      status: 'needs_input';
      reason: NeedsInputReason;
      candidates: Candidate[];
      unknownSdks: string[];
    };

/** Maps `--module-profile` and `--sdk` values to profiles, rejecting unknown ones. */
export function profilesFromFlags(
  manifest: ModuleProfiles,
  flags: { moduleProfiles: string[]; sdks: string[] },
): string[] {
  const profiles = new Set<string>();
  for (const profile of flags.moduleProfiles) {
    if (!(profile in manifest.profiles)) {
      throw new Error(
        `Unknown module profile "${profile}". Known profiles: ${Object.keys(manifest.profiles).join(', ')}`,
      );
    }
    profiles.add(profile);
  }
  const aliases = Object.values(manifest.sdks);
  for (const sdk of flags.sdks) {
    const match = aliases.find((entry) => entry.alias === sdk);
    if (!match) {
      throw new Error(
        `Unknown SDK "${sdk}". Known SDKs: ${aliases.map((entry) => entry.alias).join(', ')}`,
      );
    }
    profiles.add(match.profile);
  }
  return [...profiles];
}

/**
 * Suggests profiles from a client's telemetry. Telemetry is per client, not per credential,
 * so the plan is only ready when the credential is the client's only one, or every SDK the
 * client runs needs the same profile. Anything else needs the user to choose.
 */
export function planFromUsage(
  manifest: ModuleProfiles,
  usage: SdkUsage,
  credentialCount: number,
): Plan {
  const total = Object.values(usage).reduce((sum, rate) => sum + rate, 0);
  const shares = new Map<string, { share: number; sdks: string[] }>();
  const unknownSdks: string[] = [];
  for (const [sdkId, rate] of Object.entries(usage)) {
    const entry = manifest.sdks[sdkId];
    if (!entry) {
      unknownSdks.push(sdkId);
      continue;
    }
    const seen = shares.get(entry.profile) ?? { share: 0, sdks: [] };
    seen.share += total > 0 ? rate / total : 0;
    seen.sdks.push(entry.alias);
    shares.set(entry.profile, seen);
  }

  const candidates = Object.entries(manifest.profiles)
    .map(([profile, { description }]): Candidate => {
      const seen = shares.get(profile);
      return seen
        ? { profile, description, sdks: seen.sdks, share: seen.share, suggested: true }
        : { profile, description, sdks: aliasesOf(manifest, profile), suggested: false };
    })
    .sort((a, b) => (b.share ?? -1) - (a.share ?? -1));

  const needsInput = (reason: NeedsInputReason): Plan => ({
    status: 'needs_input',
    reason,
    candidates,
    unknownSdks,
  });
  if (total === 0) return needsInput('no_telemetry');
  if (unknownSdks.length > 0) return needsInput('unknown_sdk');
  if (shares.size > 1 && credentialCount > 1) return needsInput('ambiguous_attribution');
  return { status: 'ready', profiles: [...shares.keys()], candidates };
}

function aliasesOf(manifest: ModuleProfiles, profile: string): string[] {
  return Object.values(manifest.sdks)
    .filter((entry) => entry.profile === profile)
    .map((entry) => entry.alias);
}
