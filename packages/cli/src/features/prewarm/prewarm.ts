import checkbox from '@inquirer/checkbox';
import {
  createProfileResolver,
  isInteractive,
  moduleState,
  registerModuleProfile,
  requireString,
  type ApiResponse,
  type ModuleState,
  type ProfileResolver,
} from '@spotify-confidence/core';
import {
  extractFlags,
  isJsonOutput,
  markFailed,
  message,
  print,
  warn,
  withSpinner,
  type FormatFlags,
} from '@output/index.js';
import { isDryRun, printApiError, requireAuth } from '@utils/index.js';
import { clientOf, countCredentials, fetchSdkUsage, getCredential } from './api.js';
import {
  planFromUsage,
  profilesFromFlags,
  resolveUsage,
  validateFlags,
  type Candidate,
  type Plan,
  type Unsupported,
  type Unverified,
} from './plan.js';

/** Exit code when the CLI needs a choice it can't make alone (no TTY, or JSON output). */
export const NEEDS_INPUT_EXIT_CODE = 2;
const WAIT_INTERVAL_MS = 5_000;
const WAIT_TIMEOUT_MS = 10 * 60 * 1000;

export type PrewarmOptions = {
  credential: string;
  moduleProfiles: string[];
  sdks: string[];
  wait: boolean;
  authProfile?: string;
};

type NeedsInput = Extract<Plan, { status: 'needs_input' }>;

type ProfileResult = {
  profile: string;
  status: 'registered' | 'failed' | 'published' | 'exists' | 'pending';
  error?: string;
};

const RESULT_COLUMNS = [
  { key: 'profile', header: 'Module profile' },
  { key: 'status', header: 'Status' },
  { key: 'error', header: 'Note' },
] as const;

export async function prewarm(
  argv: Record<string, unknown>,
  options: PrewarmOptions,
): Promise<void> {
  const flags = extractFlags(argv);
  clientOf(options.credential);
  validateFlags(options);

  const token = await requireAuth(options.authProfile);
  if (!token) return;
  const credential = unwrap(await getCredential(token, options.credential));
  if (!credential) return;

  const resolve = createProfileResolver();
  const explicit = options.moduleProfiles.length > 0 || options.sdks.length > 0;
  const profiles = explicit
    ? await flagProfiles(resolve, options)
    : await suggestProfiles({ token, resolve, client: credential.client, options, flags });
  if (!profiles) return;

  if (isDryRun(argv)) {
    print({
      flags,
      data: { credential: credential.name, moduleProfiles: profiles.join(', ') },
      json: { credential: credential.name, profiles },
    });
    return;
  }

  // Read the CDN before registering, so --wait can tell a new build from an existing one.
  const baselines = options.wait
    ? new Map(
        await Promise.all(
          profiles.map(async (p) => [p, await moduleState(credential.secret, p)] as const),
        ),
      )
    : undefined;

  const results: ProfileResult[] = [];
  for (const profile of profiles) {
    const registered = await registerModuleProfile(credential.secret, profile);
    results.push(
      registered.ok
        ? { profile, status: 'registered' }
        : { profile, status: 'failed', error: registered.error.message },
    );
  }
  if (baselines) await waitForModules(credential.secret, results, baselines);

  print({
    flags,
    data: results,
    columns: [...RESULT_COLUMNS],
    json: { credential: credential.name, results },
  });
  if (results.some((r) => r.status === 'failed' || r.status === 'pending')) markFailed();
}

async function flagProfiles(resolve: ProfileResolver, options: PrewarmOptions) {
  const { profiles, unverified } = await profilesFromFlags(resolve, options);
  warnUnverified(unverified);
  return profiles;
}

async function suggestProfiles(args: {
  token: string;
  resolve: ProfileResolver;
  client: string;
  options: PrewarmOptions;
  flags: FormatFlags;
}): Promise<string[] | undefined> {
  const { token, resolve, client, options, flags } = args;
  const [usage, count] = await Promise.all([
    fetchSdkUsage(token, client),
    countCredentials(token, client),
  ]);
  const sdkUsage = unwrap(usage);
  const credentialCount = unwrap(count);
  if (sdkUsage === undefined || credentialCount === undefined) return undefined;

  const plan = planFromUsage(await resolveUsage(resolve, sdkUsage), credentialCount);
  warnUnsupported(plan.unsupported);
  warnUnverified(plan.unverified);
  if (plan.status === 'ready') {
    if (plan.unknownSdks.length > 0) {
      warn(`Ignoring SDKs this CLI doesn't know: ${plan.unknownSdks.join(', ')}.`);
    }
    return plan.profiles;
  }
  if (isInteractive() && !isJsonOutput(flags)) return promptForProfiles(plan, options.credential);
  reportNeedsInput(plan, options.credential, flags);
  return undefined;
}

function promptForProfiles(plan: NeedsInput, credential: string): Promise<string[]> {
  return checkbox({
    message: `${explain(plan)} Which module profiles should ${credential} warm?`,
    choices: plan.candidates.map((candidate) => ({
      name: describeCandidate(candidate),
      value: candidate.profile,
      checked: candidate.suggested,
    })),
    required: true,
  });
}

function reportNeedsInput(plan: NeedsInput, credential: string, flags: FormatFlags): void {
  print({
    flags,
    data: plan.candidates.map((c) => ({
      profile: c.profile,
      sdks: c.sdks.join(', '),
      share: c.share === undefined ? '' : `${Math.round(c.share * 100)}%`,
      suggested: c.suggested ? 'yes' : '',
    })),
    columns: [
      { key: 'profile', header: 'Module profile' },
      { key: 'sdks', header: 'SDKs' },
      { key: 'share', header: 'Share' },
      { key: 'suggested', header: 'Suggested' },
    ],
    json: {
      status: 'needs_input',
      credential,
      reason: plan.reason,
      candidates: plan.candidates,
      unknownSdks: plan.unknownSdks,
      unsupported: plan.unsupported,
      unverified: plan.unverified,
      retry: `confidence clients credentials prewarm ${credential} --module-profile <profile>`,
    },
  });
  if (!isJsonOutput(flags)) message(`\n${explain(plan)} Re-run with --module-profile or --sdk.`);
  process.exitCode = NEEDS_INPUT_EXIT_CODE;
}

function warnUnsupported(unsupported: Unsupported[]): void {
  for (const { sdk, version } of unsupported) {
    warn(`${sdk} ${version} doesn't use module profiles. Upgrade it to prewarm its modules.`);
  }
}

const UNVERIFIED_CAUSE = {
  github_unavailable: 'GitHub could not be reached (rate limited?)',
  unknown_version: 'no confidence-resolver release has that version',
  no_manifest: 'its release has no module-profiles.json',
} as const;

function warnUnverified(unverified: Unverified[]): void {
  for (const { sdk, version, reason } of unverified) {
    const label = version ? `${sdk} ${version}` : sdk;
    warn(`Using the bundled profile for ${label}: ${UNVERIFIED_CAUSE[reason]}.`);
  }
}

function explain(plan: NeedsInput): string {
  switch (plan.reason) {
    case 'no_telemetry':
      return 'No resolve telemetry for this client in the last 7 days.';
    case 'unknown_sdk':
      return `Telemetry only shows SDKs this CLI doesn't know (${plan.unknownSdks.join(', ')}).`;
    case 'unverified_sdk':
      return "Some SDK versions' profiles couldn't be checked against their release.";
    case 'ambiguous_attribution':
      return 'The client has several credentials and runs SDKs that need different profiles.';
    default:
      return plan.reason satisfies never;
  }
}

function describeCandidate(candidate: Candidate): string {
  const share = candidate.share === undefined ? '' : ` ${Math.round(candidate.share * 100)}%`;
  return `${candidate.profile}  ${candidate.sdks.join(', ')}${share}`;
}

/**
 * Waits until each registered profile's module changes on the CDN. A module that was already
 * there only counts once its validator changes; without a validator a new build can't be told
 * apart, so it is reported as `exists`.
 */
async function waitForModules(
  secret: string,
  results: ProfileResult[],
  baselines: Map<string, ModuleState>,
): Promise<void> {
  const deadline = Date.now() + WAIT_TIMEOUT_MS;
  const waiting = () => results.filter((result) => result.status === 'registered');
  await withSpinner('Waiting for modules to be published...', async () => {
    while (waiting().length > 0) {
      for (const result of waiting()) {
        const before = baselines.get(result.profile);
        const now = await moduleState(secret, result.profile);
        if (!now.published) continue;
        if (!before?.published || (now.validator && now.validator !== before.validator)) {
          result.status = 'published';
        } else if (!now.validator) {
          result.status = 'exists';
          result.error = "A module exists, but the CDN can't confirm it is the new build.";
        }
      }
      if (waiting().length === 0 || Date.now() >= deadline) return;
      await new Promise((resolve) => setTimeout(resolve, WAIT_INTERVAL_MS));
    }
  });
  for (const result of waiting()) {
    result.status = 'pending';
    result.error = 'No new module published within 10 minutes.';
  }
}

function unwrap<T>(result: ApiResponse<T>): T | undefined {
  if (result.ok) return result.data;
  printApiError(result);
  return undefined;
}

export function readPrewarmOptions(argv: Record<string, unknown>): PrewarmOptions {
  return {
    credential: requireString(argv.credential, 'credential'),
    moduleProfiles: listFlag(argv['module-profile']),
    sdks: listFlag(argv.sdk),
    wait: argv.wait === true,
    authProfile: argv.profile === undefined ? undefined : requireString(argv.profile, '--profile'),
  };
}

/** Accepts repeated and comma-separated values: `--sdk java --sdk go,js`. */
function listFlag(value: unknown): string[] {
  const values: unknown[] = Array.isArray(value) ? value : value === undefined ? [] : [value];
  return values
    .flatMap((v) => String(v).split(','))
    .map((v) => v.trim())
    .filter(Boolean);
}
