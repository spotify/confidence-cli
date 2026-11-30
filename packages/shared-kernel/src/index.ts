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
