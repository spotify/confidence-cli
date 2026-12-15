import checkbox from '@inquirer/checkbox';
import {
  isInteractive,
  isModulePublished,
  registerModuleProfile,
  requireString,
  type ApiResponse,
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
  type Candidate,
  type Plan,
  type Unsupported,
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
  status: 'registered' | 'failed' | 'published' | 'pending';
  error?: string;
};

export async function prewarm(
  argv: Record<string, unknown>,
  options: PrewarmOptions,
): Promise<void> {
  const flags = extractFlags(argv);
  clientOf(options.credential);
  const explicit = await profilesFromFlags(options);

  const token = await requireAuth(options.authProfile);
  if (!token) return;
  const credential = unwrap(await getCredential(token, options.credential));
  if (!credential) return;

  const profiles =
    explicit.length > 0
      ? explicit
      : await suggestProfiles({ token, client: credential.client, options, flags });
  if (!profiles) return;

  if (isDryRun(argv)) {
    print({
      flags,
      data: { credential: credential.name, profiles: profiles.join(', ') },
      json: { credential: credential.name, profiles },
    });
    return;
  }

  const results: ProfileResult[] = [];
  for (const profile of profiles) {
    const registered = await registerModuleProfile(credential.secret, profile);
    results.push(
      registered.ok
        ? { profile, status: 'registered' }
        : { profile, status: 'failed', error: registered.error.message },
    );
  }
  if (options.wait) await waitForModules(credential.secret, results);

  print({
    flags,
    data: results,
    columns: [
      { key: 'profile', header: 'Profile' },
      { key: 'status', header: 'Status' },
      { key: 'error', header: 'Error' },
    ],
    json: { credential: credential.name, results },
  });
  if (results.some((r) => r.status === 'failed' || r.status === 'pending')) markFailed();
}

async function suggestProfiles(args: {
  token: string;
  client: string;
  options: PrewarmOptions;
  flags: FormatFlags;
}): Promise<string[] | undefined> {
  const { token, client, options, flags } = args;
  const [usage, count] = await Promise.all([
    fetchSdkUsage(token, client),
    countCredentials(token, client),
  ]);
  const sdkUsage = unwrap(usage);
  const credentialCount = unwrap(count);
  if (sdkUsage === undefined || credentialCount === undefined) return undefined;

  const plan = planFromUsage(await resolveUsage(sdkUsage), credentialCount);
  if (!isJsonOutput(flags)) warnUnsupported(plan.unsupported);
  if (plan.status === 'ready') return plan.profiles;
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
      { key: 'profile', header: 'Profile' },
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

function explain(plan: NeedsInput): string {
  switch (plan.reason) {
    case 'no_telemetry':
      return 'No resolve telemetry for this client in the last 7 days.';
    case 'unknown_sdk':
      return `Telemetry shows SDKs this CLI doesn't know (${plan.unknownSdks.join(', ')}).`;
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

async function waitForModules(secret: string, results: ProfileResult[]): Promise<void> {
  const deadline = Date.now() + WAIT_TIMEOUT_MS;
  const waiting = () => results.filter((result) => result.status === 'registered');
  await withSpinner('Waiting for modules to be published...', async () => {
    while (waiting().length > 0) {
      for (const result of waiting()) {
        if (await isModulePublished(secret, result.profile)) result.status = 'published';
      }
      if (waiting().length === 0 || Date.now() >= deadline) return;
      await new Promise((resolve) => setTimeout(resolve, WAIT_INTERVAL_MS));
    }
  });
  for (const result of waiting()) {
    result.status = 'pending';
    result.error = 'Not published within 10 minutes.';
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
