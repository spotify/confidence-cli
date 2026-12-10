import { bearerAuthorization } from '../auth/bearer.js';
import { userAgent } from '../system/client-info.js';
import { isTelemetryEnabled } from '../telemetry/consent.js';

export function confidenceHeaders(token?: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'User-Agent': userAgent({ usage: isTelemetryEnabled() }),
    ...(token ? { Authorization: bearerAuthorization(token) } : {}),
  };
}
