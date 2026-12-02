import {
  getGoal,
  type GoalDescriptor,
  type OnboardingGoal,
} from '@spotify-confidence/shared-kernel';
import { BROWSER_PLATFORMS, conjoin } from '@spotify-confidence/core';

function isBrowserFramework(framework: string | null): boolean {
  return !!framework && BROWSER_PLATFORMS.has(framework);
}

export function isGoalAvailable(goal: GoalDescriptor, framework: string | null): boolean {
  return !goal.requiresBrowserFramework || isBrowserFramework(framework);
}

export function incompatibleGoals(
  goals: OnboardingGoal[],
  framework: string | null,
): GoalDescriptor[] {
  return goals.map(getGoal).filter((g) => !isGoalAvailable(g, framework));
}

export function hasIncompatibleFramework(
  goals: OnboardingGoal[],
  framework: string | null,
): boolean {
  return incompatibleGoals(goals, framework).length > 0;
}

export function goalNames(goals: GoalDescriptor[]): string {
  return conjoin(goals.map((g) => g.name));
}

export function goalFeatures(goals: GoalDescriptor[]): string {
  return conjoin(goals.map((g) => g.feature));
}
