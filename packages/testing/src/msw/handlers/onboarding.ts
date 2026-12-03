import { http, HttpResponse } from 'msw';
import {
  COUNTRY_VALIDATE_PATH,
  ONBOARDING_ACCOUNTS_PATH,
  ONBOARDING_BASE_URL,
} from '@spotify-confidence/shared-kernel';

const COUNTRY_URL = `${ONBOARDING_BASE_URL}${COUNTRY_VALIDATE_PATH}`;
const ACCOUNTS_URL = `${ONBOARDING_BASE_URL}${ONBOARDING_ACCOUNTS_PATH}`;

type QueuedResponse = { status: number; body: object };

/** Answers the sign-up country check. */
export function countryCheck(allowed = true) {
  return http.get(COUNTRY_URL, () => HttpResponse.json({ allowed }));
}

/** A failed account creation carrying a `google.rpc.ErrorInfo` reason, as the backend sends. */
export function accountRefused(reason: string, message = 'Refused'): QueuedResponse {
  return {
    status: 400,
    body: {
      code: 9,
      message,
      details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason }],
    },
  };
}

/** A successful account creation response for `loginId`. */
export function accountCreated(loginId: string, displayName = 'Acme'): QueuedResponse {
  return {
    status: 200,
    body: { name: `accounts/${loginId}`, externalId: `org_${loginId}`, loginId, displayName },
  };
}

/**
 * Responds to account creation with each queued response in turn, repeating the last one.
 * Register `handler` with `server.use()` and read `requests` (parsed bodies) afterwards.
 */
export function captureAccountCreation(...responses: QueuedResponse[]) {
  const requests: unknown[] = [];
  const handler = http.post(ACCOUNTS_URL, async ({ request }) => {
    requests.push(await request.json());
    const { status, body } = responses[Math.min(requests.length, responses.length) - 1];
    return HttpResponse.json(body, { status });
  });
  return { requests, handler };
}

export const onboardingHandlers = [countryCheck()];
