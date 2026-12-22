import {
  COUNTRY_VALIDATE_PATH,
  ENV_VARS,
  ONBOARDING_ACCOUNTS_PATH,
  ONBOARDING_BASE_URL,
} from '@spotify-confidence/shared-kernel';
import { confidenceHeaders } from '../api/headers.js';
import { env } from '../system/env.js';
import { withTimeout } from '../system/timeout.js';
import { describeAccountFailure } from './messages.js';
import type { CreateAccountFailure, CreatedAccount, NewAccount } from './types.js';

const CREATE_TIMEOUT_MS = 120_000;
const COUNTRY_TIMEOUT_MS = 10_000;
const ERROR_INFO_TYPE = 'type.googleapis.com/google.rpc.ErrorInfo';
const AUTH_CONNECTIONS = [{ googleAuthConnection: {} }, { passwordAuthConnection: {} }];

const REASONS: Record<string, CreateAccountFailure> = {
  ACCOUNT_ALREADY_EXISTS: 'already-has-account',
  ACCOUNT_UNDER_REVIEW: 'under-review',
};

type ErrorBody = { message?: string; details?: unknown };

function onboardingUrl(path: string): string {
  return `${env(ENV_VARS.onboardingUrl, ONBOARDING_BASE_URL)}${path}`;
}

/** Whether sign-up is open in the caller's country; `true` when the check itself fails. */
export async function isCountrySupported(signal?: AbortSignal): Promise<boolean> {
  try {
    const res = await fetch(onboardingUrl(COUNTRY_VALIDATE_PATH), {
      signal: withTimeout(COUNTRY_TIMEOUT_MS, signal),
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

/**
 * Creates a workspace for the user behind `token` (the signup sign-in's token). Posts once; a
 * refusal throws an error that says why and what to do next.
 */
export async function createWorkspace(
  token: string,
  account: NewAccount,
  signal?: AbortSignal,
): Promise<CreatedAccount> {
  let res: Response;
  try {
    res = await fetch(onboardingUrl(ONBOARDING_ACCOUNTS_PATH), {
      method: 'POST',
      headers: confidenceHeaders(token),
      body: JSON.stringify({
        account: {
          ...account,
          authConnections: AUTH_CONNECTIONS,
          region: `REGION_${account.region}`,
        },
      }),
      signal: withTimeout(CREATE_TIMEOUT_MS, signal),
    });
  } catch (err) {
    if (signal?.aborted) throw signal.reason;
    const message = (err as Error).message;
    throw new Error(describeAccountFailure({ reason: 'unavailable', message }), { cause: err });
  }

  if (res.ok) return (await res.json()) as CreatedAccount;

  const body = (await res.json().catch(() => ({}))) as ErrorBody;
  const message = body.message ?? res.statusText;
  throw new Error(describeAccountFailure({ reason: classify(res.status, body, message), message }));
}
