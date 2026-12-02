import { ENV_VARS, ONBOARDING_BASE_URL } from '@spotify-confidence/shared-kernel';
import { bearerAuthorization } from '../auth/bearer.js';
import { env } from '../system/env.js';
import type {
  CreateAccountFailure,
  CreateAccountResult,
  CreatedAccount,
  LoginMethod,
  NewAccount,
} from './types.js';

const CREATE_TIMEOUT_MS = 120_000;
const CREATE_ATTEMPTS = 3;
const RETRY_DELAY_MS = 3_000;
const UNDER_REVIEW_CODE = 9;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function onboardingUrl(path: string): string {
  return `${env(ENV_VARS.onboardingUrl, ONBOARDING_BASE_URL)}${path}`;
}

/** Whether a workspace name is free. */
export async function isLoginIdAvailable(loginId: string): Promise<boolean> {
  const url = new URL(onboardingUrl('/v1/loginIdAvailability:check'));
  url.searchParams.set('login_id', loginId);
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`Could not check workspace name: ${res.status}`);
  const { available } = (await res.json()) as { available?: boolean };
  return available === true;
}

const AUTH_CONNECTIONS: Record<LoginMethod, object[]> = {
  google: [{ googleAuthConnection: {} }],
  password: [{ passwordAuthConnection: {} }],
  both: [{ googleAuthConnection: {} }, { passwordAuthConnection: {} }],
};

function requestBody(account: NewAccount): string {
  return JSON.stringify({
    account: {
      displayName: account.displayName,
      loginId: account.loginId,
      region: `REGION_${account.region}`,
      authConnections: AUTH_CONNECTIONS[account.loginMethod],
      adminEmail: account.adminEmail,
      allowedLoginEmailDomains: account.allowedLoginEmailDomains ?? [],
    },
  });
}

function classifyBadRequest(code: number | undefined, message: string): CreateAccountFailure {
  const text = message.toLowerCase();
  if (code === UNDER_REVIEW_CODE) {
    return /verif|email/.test(text) ? 'email-not-verified' : 'under-review';
  }
  if (text.includes('work email')) return 'work-email-required';
  if (text.includes('already have an account')) return 'already-has-account';
  return 'invalid';
}

function classify(status: number, code: number | undefined, message: string): CreateAccountFailure {
  if (status === 400) return classifyBadRequest(code, message);
  if (status === 401) return 'unauthorized';
  if (status === 409) return 'name-taken';
  return 'unavailable';
}

async function postAccount(token: string, body: string): Promise<CreateAccountResult> {
  let res: Response;
  try {
    res = await fetch(onboardingUrl('/v1/accounts'), {
      method: 'POST',
      headers: { Authorization: bearerAuthorization(token), 'Content-Type': 'application/json' },
      body,
      signal: AbortSignal.timeout(CREATE_TIMEOUT_MS),
    });
  } catch (err) {
    return { ok: false, reason: 'unavailable', message: (err as Error).message };
  }

  if (res.ok) return { ok: true, account: (await res.json()) as CreatedAccount };

  const error = (await res.json().catch(() => ({}))) as { code?: number; message?: string };
  const message = error.message ?? res.statusText;
  return { ok: false, reason: classify(res.status, error.code, message), message };
}

/**
 * Creates a Confidence workspace for the user behind `token` (a signup-client token).
 * Retries when the service is unavailable or times out.
 */
export async function createAccount(
  token: string,
  account: NewAccount,
): Promise<CreateAccountResult> {
  const body = requestBody(account);
  let result = await postAccount(token, body);
  for (let attempt = 1; attempt < CREATE_ATTEMPTS; attempt++) {
    if (result.ok || result.reason !== 'unavailable') return result;
    await sleep(RETRY_DELAY_MS);
    result = await postAccount(token, body);
  }
  return result;
}
