import { SKILLS_RAW_BASE_URL, ENV_VARS } from '@spotify-confidence/shared-kernel';
import { env } from './system/env.js';

export const CONFIDENCE_SITE_URL = 'https://confidence.spotify.com/';
export const CONFIDENCE_DOCS_URL = 'https://confidence.spotify.com/docs';
/** Builds an absolute docs URL from a path relative to the docs root (e.g. `sdks/server/java`). */
export function docsUrl(path: string): string {
  return `${CONFIDENCE_DOCS_URL}/${path.replace(/^\/+/, '')}`;
}

export const CONFIDENCE_DASHBOARD_URL = 'https://app.confidence.spotify.com';

export const PLUGIN_MARKETPLACE_NAME = 'confidence';
export const PLUGIN_NAME = 'confidence';

export function skillsBaseUrl(): string {
  return env(ENV_VARS.skillsUrl, SKILLS_RAW_BASE_URL);
}
