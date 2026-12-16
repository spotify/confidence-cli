import { http, HttpResponse } from 'msw';
import { JWT_CLAIMS } from '@spotify-confidence/shared-kernel';
import { deviceAuthorization } from '../auth/device.js';
import { buildTestJwt } from '../auth/jwt.js';
import { AUTH_URL, DEVICE_CODE_URL, tokenError } from './handlers/auth.js';
import { server } from './server.js';

type DeviceGrant = Parameters<typeof deviceAuthorization>[0];

/** Hands out a device code and approves its first poll with `accessToken`. `once` answers a single sign-in. */
export function approveDeviceLogin(
  accessToken = buildTestJwt({ [JWT_CLAIMS.accountName]: 'accounts/acme' }),
  { once = false, grant }: { once?: boolean; grant?: DeviceGrant } = {},
) {
  server.use(
    http.post(DEVICE_CODE_URL, () => HttpResponse.json(deviceAuthorization(grant)), { once }),
    http.post(
      AUTH_URL,
      async ({ request }) => {
        const type = new URLSearchParams(await request.clone().text()).get('grant_type');
        if (!type?.endsWith(':device_code')) return undefined;
        return HttpResponse.json({ access_token: accessToken });
      },
      { once },
    ),
  );
  return accessToken;
}

/** Hands out a device code, then refuses it as if denied in the browser. */
export function denyDeviceLogin() {
  server.use(
    http.post(DEVICE_CODE_URL, () => HttpResponse.json(deviceAuthorization())),
    tokenError(403, { error: 'access_denied' }),
  );
}
