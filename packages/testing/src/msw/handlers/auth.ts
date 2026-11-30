import { http, HttpResponse } from 'msw';
import { AUTH_HOST, AUTH_TOKEN_PATH } from '@spotify-confidence/shared-kernel';
import { TEST_REFRESH_TOKEN } from '../../internal/config-files.js';
import { tokenBody } from '../../internal/responses.js';

const AUTH_URL = `https://${AUTH_HOST}${AUTH_TOKEN_PATH}`;

/** Responds to the OAuth token endpoint with the given access token. */
export function tokenResponse(
  accessToken = 'test-access-token',
  refreshToken = TEST_REFRESH_TOKEN,
) {
  return http.post(AUTH_URL, () => HttpResponse.json(tokenBody(accessToken, refreshToken)));
}

export function tokenError(status = 401) {
  return http.post(AUTH_URL, () => HttpResponse.json({}, { status }));
}

export const authHandlers = [tokenResponse()];
