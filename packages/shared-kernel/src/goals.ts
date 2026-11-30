import type { OnboardingGoal } from './types.js';

export type OnboardingFeature = 'flags' | 'events' | 'recordings';

export type GoalDescriptor = {
  id: OnboardingGoal;
  /** CLI `--features` value that pre-selects this goal. */
  feature: OnboardingFeature;
  /** Short label for selection lists. */
  label: string;
  /** Lower-case name used in running text. */
  name: string;
  /** What gets integrated, used in the onboarding prompt preamble. */
  productName: string;
  /** Onboarding step shown to the user. */
  step: string;
  /** Only available for browser frameworks. */
  requiresBrowserFramework: boolean;
};

export const ONBOARDING_GOALS: readonly GoalDescriptor[] = [
  {
    id: 'feature-flags',
    feature: 'flags',
    label: 'Flags',
    name: 'feature flags',
    productName: 'the Confidence SDK',
    step: 'create your first feature flag',
    requiresBrowserFramework: false,
  },
  {
    id: 'event-tracking',
    feature: 'events',
    label: 'Events',
    name: 'event tracking',
    productName: 'Confidence Event Tracking',
    step: 'instrument event tracking to measure user behavior',
    requiresBrowserFramework: false,
  },
  {
    id: 'session-recordings',
    feature: 'recordings',
    label: 'Recordings (β)',
    name: 'session recordings',
    productName: 'Confidence Session Recording',
    step: 'set up session recordings to capture user sessions',
    requiresBrowserFramework: true,
  },
];

export const ONBOARDING_FEATURES: readonly OnboardingFeature[] = ONBOARDING_GOALS.map(
  (g) => g.feature,
);

export const FEATURE_TO_GOAL = Object.fromEntries(
  ONBOARDING_GOALS.map((g) => [g.feature, g.id]),
) as Record<OnboardingFeature, OnboardingGoal>;

export function getGoal(id: OnboardingGoal): GoalDescriptor {
  return ONBOARDING_GOALS.find((g) => g.id === id)!;
}

/** Maps `--features` values to goals, dropping unknown values and duplicates. */
export function goalsFromFeatures(features: readonly string[]): OnboardingGoal[] {
  const goals = features
    .map((f) => FEATURE_TO_GOAL[f as OnboardingFeature])
    .filter((g): g is OnboardingGoal => g !== undefined);
  return [...new Set(goals)];
}
