import type { GoalDescriptor } from '@spotify-confidence/shared-kernel';
import type { TelemetryEvent } from '@spotify-confidence/core';

export function goalsSelected(goals: string[]): TelemetryEvent {
  return { step: 'select-goal.select', action: goals.join(',') };
}

export function goalsIncompatibleContinued(
  dropped: GoalDescriptor[],
  framework: string,
): TelemetryEvent {
  const features = dropped.map((g) => g.feature).join('+');
  return { step: `select-goal.${features}-incompatible`, action: `continued:${framework}` };
}
