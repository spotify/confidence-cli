export type {
  AuthState,
  IdeId,
  JsonObject,
  OnboardingGoal,
  PluginScope,
  Region,
  ProviderId,
  DetectedProvider,
} from './types.js';
export { noop } from './noop.js';
export { isDefined } from './guards.js';
export { isWindows } from './platform.js';
export {
  ONBOARDING_GOALS,
  ONBOARDING_FEATURES,
  FEATURE_TO_GOAL,
  getGoal,
  goalsFromFeatures,
  type GoalDescriptor,
  type OnboardingFeature,
} from './goals.js';
export {
  CONFIDENCE_DOMAIN,
  regionalUrl,
  AUTH_HOST,
  AUTH_TOKEN_PATH,
  AUTH_AUDIENCE,
  AUTH_CALLBACK_PORT,
  MCP_BASE_URL,
  TELEMETRY_KEY_URL,
  TELEMETRY_PUBLISH_PATH,
  SKILLS_RAW_BASE_URL,
  JWT_CLAIMS,
  CONFIG_DIR_ENV,
  CONFIG_FILE,
  CREDENTIALS_FILE,
} from './endpoints.js';
