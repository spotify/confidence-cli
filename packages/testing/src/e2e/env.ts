import {
  ENV_VARS,
  TELEMETRY_KEY_URL,
  TELEMETRY_PUBLISH_PATH,
} from '@spotify-confidence/shared-kernel';

export const TELEMETRY_KEY_PATH = new URL(TELEMETRY_KEY_URL).pathname;

/**
 * Baseline environment variables injected into every e2e terminal session.
 *
 * Forces a consistent terminal environment regardless of the host machine's
 * locale, CI mode, or color support settings.
 */
export const E2E_BASE_ENV: Record<string, string> = {
  CI: '0',
  BROWSER: 'none',
  TERM: 'xterm-256color',
  FORCE_COLOR: '1',
  NODE_ENV: 'test',
};

/**
 * Builds environment variables that point Confidence service URLs
 * at the mock HTTP server.
 *
 * @param baseUrl - The mock server's base URL (e.g. `http://127.0.0.1:12345`).
 * @returns A record of `CONFIDENCE_*` env vars ready to merge into the session env.
 */
export function buildMockEnv(baseUrl: string): Record<string, string> {
  return {
    [ENV_VARS.authUrl]: baseUrl,
    [ENV_VARS.mcpUrl]: baseUrl,
    [ENV_VARS.onboardingUrl]: baseUrl,
    [ENV_VARS.skillsUrl]: `${baseUrl}/skills`,
    [ENV_VARS.telemetryKeyUrl]: `${baseUrl}${TELEMETRY_KEY_PATH}`,
    [ENV_VARS.telemetryEventsUrl]: `${baseUrl}${TELEMETRY_PUBLISH_PATH}`,
  };
}
