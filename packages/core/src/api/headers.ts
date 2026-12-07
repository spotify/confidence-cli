import { bearerAuthorization } from '../auth/bearer.js';
import { userAgent } from '../system/client-info.js';

/** Headers for every request to a Confidence service. */
export function confidenceHeaders(token?: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'User-Agent': userAgent(),
    ...(token ? { Authorization: bearerAuthorization(token) } : {}),
  };
}
