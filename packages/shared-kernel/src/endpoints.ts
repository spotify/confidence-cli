import type { Region } from './types.js';

export const CONFIDENCE_DOMAIN = 'confidence.dev';

export function regionalUrl(service: string, region: Region): string {
  return `https://${service}.${region.toLowerCase()}.${CONFIDENCE_DOMAIN}`;
}

export const AUTH_HOST = `auth.${CONFIDENCE_DOMAIN}`;
export const AUTH_TOKEN_PATH = '/oauth/token';
export const AUTH_AUDIENCE = `https://${CONFIDENCE_DOMAIN}/`;
export const AUTH_CALLBACK_PORT = 8084;

export const MCP_BASE_URL = `https://mcp.${CONFIDENCE_DOMAIN}`;

export const TELEMETRY_KEY_URL = `https://onboarding.${CONFIDENCE_DOMAIN}/v1/agentTelemetryKey:acquire`;
export const TELEMETRY_PUBLISH_PATH = '/v1/events:publish';

export const SKILLS_RAW_BASE_URL =
  'https://raw.githubusercontent.com/spotify/confidence-ai-plugins/main/skills';

export const JWT_CLAIMS = {
  region: `https://${CONFIDENCE_DOMAIN}/region`,
  organization: `https://${CONFIDENCE_DOMAIN}/org_login_id`,
  accountName: `https://${CONFIDENCE_DOMAIN}/account_name`,
} as const;

export const CONFIG_DIR_ENV = 'CONFIDENCE_CONFIG_DIR';
export const CONFIG_FILE = 'config.json';
export const CREDENTIALS_FILE = 'credentials.json';
