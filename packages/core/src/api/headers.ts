import { bearerAuthorization } from '../auth/bearer.js';
import { userAgent } from '../system/client-info.js';
import { isTelemetryEnabled } from '../telemetry/consent.js';

/** Says how the CLI is used (CI, agent) only when telemetry is allowed. */
export function confidenceUserAgent(): string {
  return userAgent({ usage: isTelemetryEnabled() });
}

export function confidenceHeaders(token?: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'User-Agent': confidenceUserAgent(),
    ...(token ? { Authorization: bearerAuthorization(token) } : {}),
  };
}
