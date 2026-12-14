import {
  ONBOARDING_BOOTSTRAP_PATH,
  type ApiClientCredentials,
  type Region,
} from '@spotify-confidence/shared-kernel';
import { onboardingUrl } from '../api/onboarding-url.js';
import { isRecord } from '../utils/guards.js';
import { errorInfoReason, type ErrorBody } from './client.js';
import type { CreateAccountFailure, CreatedAccount } from './types.js';

const BOOTSTRAP_TIMEOUT_MS = 120_000;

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

function isBootstrapResponse(value: unknown): value is BootstrappedAccount {
  if (!isRecord(value)) return false;
  const { account, apiClient, flagClient } = value;
  return (
    isRecord(account) &&
    typeof account.name === 'string' &&
    typeof account.loginId === 'string' &&
    typeof account.displayName === 'string' &&
    (account.mustClaimBy === undefined || typeof account.mustClaimBy === 'string') &&
    isRecord(apiClient) &&
    typeof apiClient.clientId === 'string' &&
    apiClient.clientId.trim() !== '' &&
    typeof apiClient.clientSecret === 'string' &&
    apiClient.clientSecret.trim() !== '' &&
    (flagClient === undefined ||
      (isRecord(flagClient) &&
        typeof flagClient.name === 'string' &&
        (flagClient.clientSecret === undefined || typeof flagClient.clientSecret === 'string')))
  );
}

function classify(status: number, body: ErrorBody, message: string): BootstrapAccountFailure {
  const reason = errorInfoReason(body);
  if (reason && Object.hasOwn(REASONS, reason)) return REASONS[reason];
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
  const url = onboardingUrl(ONBOARDING_BOOTSTRAP_PATH);
  const companyWebsite = request.companyWebsite ?? suggestCompanyWebsite(request.email);
  const timeout = signal
    ? AbortSignal.any([signal, AbortSignal.timeout(BOOTSTRAP_TIMEOUT_MS)])
    : AbortSignal.timeout(BOOTSTRAP_TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      redirect: 'error',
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

  const data: unknown = await res.json().catch(() => undefined);
  signal?.throwIfAborted();
  if (res.ok) {
    if (!isBootstrapResponse(data)) {
      return { ok: false, reason: 'unavailable', message: 'Incomplete bootstrap response.' };
    }
    return { ok: true, data };
  }

  const body = isRecord(data) ? data : {};
  const message = typeof body.message === 'string' ? body.message : res.statusText;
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
      return 'Workspace creation could not be confirmed. Check your email for a claim link before trying again.';
    case 'invalid':
      return failure.message || 'Bootstrap request was rejected.';
    default: {
      const _exhaustive: never = failure.reason;
      return _exhaustive;
    }
  }
}
