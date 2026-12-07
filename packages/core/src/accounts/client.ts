import {
  COUNTRY_VALIDATE_PATH,
  ENV_VARS,
  ONBOARDING_ACCOUNTS_PATH,
  ONBOARDING_BASE_URL,
} from '@spotify-confidence/shared-kernel';
import { bearerAuthorization } from '../auth/bearer.js';
import { userAgent } from '../system/client-info.js';
import { env } from '../system/env.js';
import type {
  CreateAccountFailure,
  CreateAccountResult,
  CreatedAccount,
  NewAccount,
} from './types.js';

const CREATE_TIMEOUT_MS = 120_000;
const COUNTRY_TIMEOUT_MS = 10_000;
const ERROR_INFO_TYPE = 'type.googleapis.com/google.rpc.ErrorInfo';
const AUTH_CONNECTIONS = [{ googleAuthConnection: {} }, { passwordAuthConnection: {} }];

const REASONS: Record<string, CreateAccountFailure> = {
  ACCOUNT_ALREADY_EXISTS: 'already-has-account',
  ACCOUNT_UNDER_REVIEW: 'under-review',
};

type ErrorBody = { message?: string; details?: unknown };

function timeoutSignal(ms: number, signal?: AbortSignal): AbortSignal {
  return signal ? AbortSignal.any([signal, AbortSignal.timeout(ms)]) : AbortSignal.timeout(ms);
}

function onboardingUrl(path: string): string {
  return `${env(ENV_VARS.onboardingUrl, ONBOARDING_BASE_URL)}${path}`;
}

/** Whether sign-up is open in the caller's country; `true` when the check itself fails. */
export async function isCountrySupported(signal?: AbortSignal): Promise<boolean> {
  try {
    const res = await fetch(onboardingUrl(COUNTRY_VALIDATE_PATH), {
      signal: timeoutSignal(COUNTRY_TIMEOUT_MS, signal),
    });
    if (!res.ok) return true;
    const { allowed } = (await res.json()) as { allowed?: boolean };
    return allowed !== false;
  } catch {
    if (signal?.aborted) throw signal.reason;
    return true;
  }
}

function errorInfoReason(body: ErrorBody): string | undefined {
  if (!Array.isArray(body.details)) return undefined;
  const info = (body.details as { '@type'?: string; reason?: unknown }[]).find(
    (detail) => detail?.['@type'] === ERROR_INFO_TYPE,
  );
  return typeof info?.reason === 'string' ? info.reason : undefined;
}

function classify(status: number, body: ErrorBody, message: string): CreateAccountFailure {
  const reason = errorInfoReason(body);
  if (reason && reason in REASONS) return REASONS[reason];
  if (status === 401) return 'unauthorized';
  if (status === 400 && message.toLowerCase().includes('work email')) return 'work-email-required';
  if (status >= 500) return 'unavailable';
  return 'invalid';
}

/** Creates a workspace for the user behind `token` (a signup-client token). Posts once. */
export async function createAccount(
  token: string,
  account: NewAccount,
  signal?: AbortSignal,
): Promise<CreateAccountResult> {
  let res: Response;
  try {
    res = await fetch(onboardingUrl(ONBOARDING_ACCOUNTS_PATH), {
      method: 'POST',
      headers: {
        Authorization: bearerAuthorization(token),
        'Content-Type': 'application/json',
        'User-Agent': userAgent(),
      },
      body: JSON.stringify({
        account: {
          ...account,
          authConnections: AUTH_CONNECTIONS,
          region: `REGION_${account.region}`,
        },
      }),
      signal: timeoutSignal(CREATE_TIMEOUT_MS, signal),
    });
  } catch (err) {
    if (signal?.aborted) throw signal.reason;
    return { ok: false, reason: 'unavailable', message: (err as Error).message };
  }

  if (res.ok) return { ok: true, account: (await res.json()) as CreatedAccount };

  const body = (await res.json().catch(() => ({}))) as ErrorBody;
  const message = body.message ?? res.statusText;
  return { ok: false, reason: classify(res.status, body, message), message };
}

/** What a successful creation returns, for fakes. */
export function createdAccountFor(account: NewAccount, loginId: string): CreatedAccount {
  return { name: `accounts/${loginId}`, loginId, displayName: account.displayName };
}
