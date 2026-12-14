import { ENV_VARS, ONBOARDING_BASE_URL } from '@spotify-confidence/shared-kernel';
import { env } from '../system/env.js';

export function onboardingUrl(path: string): string {
  return `${env(ENV_VARS.onboardingUrl, ONBOARDING_BASE_URL)}${path}`;
}
