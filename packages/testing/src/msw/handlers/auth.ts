import { http, HttpResponse } from 'msw';
import {
  AUTH_DEVICE_CODE_PATH,
  AUTH_HOST,
  AUTH_TOKEN_PATH,
  AUTH_USERINFO_PATH,
} from '@spotify-confidence/shared-kernel';
import { TEST_REFRESH_TOKEN } from '../../internal/config-files.js';
import { tokenBody } from '../../internal/responses.js';

export const DEVICE_CODE_URL = `https://${AUTH_HOST}${AUTH_DEVICE_CODE_PATH}`;
export const AUTH_URL = `https://${AUTH_HOST}${AUTH_TOKEN_PATH}`;
const USERINFO_URL = `https://${AUTH_HOST}${AUTH_USERINFO_PATH}`;

/** Responds to the OAuth token endpoint with the given access token. */
export function tokenResponse(
  accessToken = 'test-access-token',
  refreshToken = TEST_REFRESH_TOKEN,
) {
  return http.post(AUTH_URL, () => HttpResponse.json(tokenBody(accessToken, refreshToken)));
}

export function tokenError(status = 401, body: object = {}) {
  return http.post(AUTH_URL, () => HttpResponse.json(body, { status }));
}

/** Responds to the OAuth userinfo endpoint with the given email. */
export function userinfoResponse(email: string, emailVerified = true) {
  return http.get(USERINFO_URL, () => HttpResponse.json({ email, email_verified: emailVerified }));
}

export function userinfoError(status = 401) {
  return http.get(USERINFO_URL, () => HttpResponse.json({}, { status }));
}

export const authHandlers = [tokenResponse(), userinfoError()];
