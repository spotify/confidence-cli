import { http, HttpResponse } from 'msw';
import { ONBOARDING_BASE_URL } from '@spotify-confidence/shared-kernel';

const AVAILABILITY_URL = `${ONBOARDING_BASE_URL}/v1/loginIdAvailability:check`;
const ACCOUNTS_URL = `${ONBOARDING_BASE_URL}/v1/accounts`;

type QueuedResponse = { status: number; body: object };

/** Answers workspace-name availability checks; names in `taken` are unavailable. */
export function loginIdAvailability(taken: string[] = []) {
  return http.get(AVAILABILITY_URL, ({ request }) => {
    const loginId = new URL(request.url).searchParams.get('login_id') ?? '';
    return HttpResponse.json({ available: !taken.includes(loginId) });
  });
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
