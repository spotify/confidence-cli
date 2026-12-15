import type { Region } from './types.js';

export const CONFIDENCE_DOMAIN = 'confidence.dev';

export function regionalUrl(service: string, region: Region): string {
  return `https://${service}.${region.toLowerCase()}.${CONFIDENCE_DOMAIN}`;
}

/** Regional REST APIs the CLI calls, as `https://<service>.<region>.confidence.dev`. */
export const REST_SERVICES = [
  'metrics',
  'events',
  'flags',
  'iam',
  'connectors',
  'recording',
  'insights',
] as const;
export type RestService = (typeof REST_SERVICES)[number];

export const AUTH_HOST = `auth.${CONFIDENCE_DOMAIN}`;
export const AUTH_TOKEN_PATH = '/oauth/token';
export const AUTH_USERINFO_PATH = '/userinfo';
export const AUTH_AUDIENCE = `https://${CONFIDENCE_DOMAIN}/`;
export const AUTH_CALLBACK_PORT = 8084;

export const MCP_BASE_URL = `https://mcp.${CONFIDENCE_DOMAIN}`;

export const ONBOARDING_BASE_URL = `https://onboarding.${CONFIDENCE_DOMAIN}`;

export const ONBOARDING_ACCOUNTS_PATH = '/v1/accounts';
export const COUNTRY_VALIDATE_PATH = '/v1/country:validate';

export const TELEMETRY_KEY_URL = `${ONBOARDING_BASE_URL}/v1/agentTelemetryKey:acquire`;
export const TELEMETRY_PUBLISH_PATH = '/v1/events:publish';

export const MCP_SERVER_PATHS = {
  'confidence-flags': '/mcp/flags',
  'confidence-docs': '/mcp/docs',
} as const;

/** The docs site's own MCP server (Mintlify), public and without login. */
export const DOCS_MCP_URL = 'https://confidence.spotify.com/docs/mcp';

export const PLUGIN_REPO_SLUG = 'spotify/confidence-ai-plugins';
export const PLUGIN_REPO_URL = `https://github.com/${PLUGIN_REPO_SLUG}/`;
export const SKILLS_RAW_BASE_URL = `https://raw.githubusercontent.com/${PLUGIN_REPO_SLUG}/main/skills`;

/** The resolver repo holds module-profiles.json, read at each SDK's release tag. */
export const RESOLVER_REPO_SLUG = 'spotify/confidence-resolver';
export const RESOLVER_RAW_BASE_URL = `https://raw.githubusercontent.com/${RESOLVER_REPO_SLUG}`;
export const RESOLVER_TAGS_API_URL = `https://api.github.com/repos/${RESOLVER_REPO_SLUG}/git/matching-refs/tags`;
export const PROFILE_REGISTER_URL = 'https://resolver.confidence.dev/v1/profile:register';
export const MODULE_CDN_URL = 'https://confidence-resolver-module-cdn.spotifycdn.com';

export const CLI_PACKAGE_NAME = '@spotify-confidence/cli';
export const NPM_REGISTRY_LATEST_URL = `https://registry.npmjs.org/${CLI_PACKAGE_NAME}/latest`;

export const JWT_CLAIMS = {
  region: `https://${CONFIDENCE_DOMAIN}/region`,
  organization: `https://${CONFIDENCE_DOMAIN}/org_login_id`,
  accountName: `https://${CONFIDENCE_DOMAIN}/account_name`,
} as const;

/** Environment variables users (and tests) can set to override endpoints and behaviour. */
export const ENV_VARS = {
  token: 'CONFIDENCE_TOKEN',
  /** Passed to IDE agents for plugin skills; the name is a contract with confidence-ai-plugins. */
  accessToken: 'CONFIDENCE_ACCESS_TOKEN',
  configDir: 'CONFIDENCE_CONFIG_DIR',
  telemetry: 'CONFIDENCE_TELEMETRY',
  organization: 'CONFIDENCE_ORGANIZATION',
  authDomain: 'CONFIDENCE_AUTH_DOMAIN',
  authUrl: 'CONFIDENCE_AUTH_URL',
  skillsUrl: 'CONFIDENCE_SKILLS_URL',
  mcpUrl: 'CONFIDENCE_MCP_URL',
  onboardingUrl: 'CONFIDENCE_ONBOARDING_URL',
  telemetryKeyUrl: 'CONFIDENCE_TELEMETRY_KEY_URL',
  telemetryEventsUrl: 'CONFIDENCE_TELEMETRY_EVENTS_URL',
  apiBaseUrl: 'CONFIDENCE_API_BASE_URL',
} as const;

export const CONFIG_DIR_ENV = ENV_VARS.configDir;
export const CONFIG_FILE = 'config.json';
export const CREDENTIALS_FILE = 'credentials.json';
