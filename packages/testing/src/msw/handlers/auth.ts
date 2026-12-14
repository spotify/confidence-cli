import { http, HttpResponse } from 'msw';
import {
  API_CLIENT_TOKEN_URL,
  AUTH_HOST,
  AUTH_TOKEN_PATH,
  AUTH_USERINFO_PATH,
} from '@spotify-confidence/shared-kernel';
import { TEST_REFRESH_TOKEN } from '../../internal/config-files.js';
import { tokenBody } from '../../internal/responses.js';

const AUTH_URL = `https://${AUTH_HOST}${AUTH_TOKEN_PATH}`;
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

/** Responds to the Confidence IAM API client token endpoint. */
export function apiClientTokenResponse(accessToken: string, expiresIn = 86400) {
  return http.post(API_CLIENT_TOKEN_URL, () =>
    HttpResponse.json({ accessToken, expiresIn: String(expiresIn) }),
  );
}

export const authHandlers = [tokenResponse(), userinfoError()];
