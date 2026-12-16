import {
  AUTH_DEVICE_CODE_PATH,
  AUTH_HOST,
  AUTH_TOKEN_PATH,
  JWT_CLAIMS,
} from '@spotify-confidence/shared-kernel';
import { http, HttpResponse, server } from '@spotify-confidence/testing';
import { buildTestJwt, deviceAuthorization } from '@spotify-confidence/testing/auth';

export const deviceUrl = `https://${AUTH_HOST}${AUTH_DEVICE_CODE_PATH}`;
export const tokenUrl = `https://${AUTH_HOST}${AUTH_TOKEN_PATH}`;

export function approveDeviceLogin(
  accessToken = buildTestJwt({ [JWT_CLAIMS.accountName]: 'Acme' }),
) {
  vi.stubEnv('BROWSER', 'none');
  server.use(
    http.post(deviceUrl, () => HttpResponse.json(deviceAuthorization())),
    http.post(tokenUrl, async ({ request }) => {
      const grant = new URLSearchParams(await request.clone().text()).get('grant_type');
      if (!grant?.endsWith(':device_code')) return undefined;
      return HttpResponse.json({ access_token: accessToken });
    }),
  );
  return accessToken;
}

export function denyDeviceLogin() {
  vi.stubEnv('BROWSER', 'none');
  server.use(
    http.post(deviceUrl, () => HttpResponse.json(deviceAuthorization())),
    http.post(tokenUrl, () => HttpResponse.json({ error: 'access_denied' }, { status: 403 })),
  );
}
