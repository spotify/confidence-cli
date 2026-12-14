import {
  ENV_VARS,
  ONBOARDING_BASE_URL,
  ONBOARDING_BOOTSTRAP_PATH,
  type ApiClientCredentials,
  type Region,
} from '@spotify-confidence/shared-kernel';
import { env } from '../system/env.js';
import type { CreateAccountFailure, CreatedAccount } from './types.js';

const BOOTSTRAP_TIMEOUT_MS = 120_000;
const ERROR_INFO_TYPE = 'type.googleapis.com/google.rpc.ErrorInfo';

const FREE_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'icloud.com',
  'me.com',
  'proton.me',
  'protonmail.com',
]);

export type BootstrapAccountRequest = {
  displayName: string;
  email: string;
  region: Region;
  companyWebsite?: string;
};

export type BootstrappedAccount = {
  account: CreatedAccount & {
    mustClaimBy?: string;
    region?: Region;
  };
  apiClient: ApiClientCredentials;
  flagClient?: {
    name: string;
    clientSecret?: string;
  };
};

export type BootstrapAccountFailure = CreateAccountFailure | 'joinable-workspace' | 'rate-limited';

export type BootstrapAccountResult =
  | { ok: true; data: BootstrappedAccount }
  | { ok: false; reason: BootstrapAccountFailure; message: string };

type ErrorBody = { message?: string; details?: unknown };

const REASONS: Record<string, BootstrapAccountFailure> = {
  ACCOUNT_ALREADY_EXISTS: 'already-has-account',
  ACCOUNT_UNDER_REVIEW: 'under-review',
  JOINABLE_WORKSPACE_EXISTS: 'joinable-workspace',
};

/** Derives a company website URL from a work email domain, skipping common free providers. */
export function suggestCompanyWebsite(email: string): string | undefined {
  const at = email.lastIndexOf('@');
  if (at === -1) return undefined;
  const domain = email
    .slice(at + 1)
    .trim()
    .toLowerCase();
  if (!domain || !domain.includes('.') || FREE_EMAIL_DOMAINS.has(domain)) return undefined;
  return `https://${domain}`;
}

function errorInfoReason(body: ErrorBody): string | undefined {
  if (!Array.isArray(body.details)) return undefined;
  const info = (body.details as { '@type'?: string; reason?: unknown }[]).find(
    (detail) => detail?.['@type'] === ERROR_INFO_TYPE,
  );
  return typeof info?.reason === 'string' ? info.reason : undefined;
}

function classify(status: number, body: ErrorBody, message: string): BootstrapAccountFailure {
  const reason = errorInfoReason(body);
  if (reason && reason in REASONS) return REASONS[reason];
  if (status === 429) return 'rate-limited';
  if (status === 401) return 'unauthorized';
  if (status === 400 && message.toLowerCase().includes('work email')) return 'work-email-required';
  if (status >= 500) return 'unavailable';
  return 'invalid';
}

/** Creates an unclaimed Confidence workspace and returns scoped API client credentials. */
export async function bootstrapAccount(
  request: BootstrapAccountRequest,
  signal?: AbortSignal,
): Promise<BootstrapAccountResult> {
  const url = `${env(ENV_VARS.onboardingUrl, ONBOARDING_BASE_URL)}${ONBOARDING_BOOTSTRAP_PATH}`;
  const companyWebsite = request.companyWebsite ?? suggestCompanyWebsite(request.email);
  const timeout = signal
    ? AbortSignal.any([signal, AbortSignal.timeout(BOOTSTRAP_TIMEOUT_MS)])
    : AbortSignal.timeout(BOOTSTRAP_TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        displayName: request.displayName,
        email: request.email,
        region: `REGION_${request.region}`,
        ...(companyWebsite ? { companyWebsite } : {}),
      }),
      signal: timeout,
    });
  } catch (err) {
    if (signal?.aborted) throw signal.reason;
    return { ok: false, reason: 'unavailable', message: (err as Error).message };
  }

  if (res.ok) {
    return { ok: true, data: (await res.json()) as BootstrappedAccount };
  }

  const body = (await res.json().catch(() => ({}))) as ErrorBody;
  const message = body.message ?? res.statusText;
  return { ok: false, reason: classify(res.status, body, message), message };
}

export function describeBootstrapFailure(failure: {
  reason: BootstrapAccountFailure;
  message: string;
}): string {
  switch (failure.reason) {
    case 'already-has-account':
      return 'An account for this email already exists. Run `confidence login` to sign in.';
    case 'joinable-workspace':
      return 'A workspace for this email domain already exists. Sign in via `confidence login` or ask your workspace admin to join.';
    case 'under-review':
      return 'Your account request is under review. You will receive an email once it is approved.';
    case 'work-email-required':
      return 'A work email address is required to bootstrap a workspace.';
    case 'rate-limited':
      return 'Too many bootstrap attempts. Wait a while and try again.';
    case 'unauthorized':
      return 'Bootstrap request was not authorized.';
    case 'unavailable':
      return `Could not reach Confidence onboarding: ${failure.message}`;
    case 'invalid':
      return failure.message || 'Bootstrap request was rejected.';
    default: {
      const _exhaustive: never = failure.reason;
      return _exhaustive;
    }
  }
}
