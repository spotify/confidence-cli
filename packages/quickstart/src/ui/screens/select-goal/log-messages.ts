import type { GoalDescriptor } from '@spotify-confidence/shared-kernel';
import { capitalize } from '@spotify-confidence/core';
import type { LogMessage } from '../../lib/log-messages.js';
import { goalFeatures, goalNames } from '../../lib/goals.js';

export function goalsChosen(goals: string): LogMessage {
  return { input: 'Select goals', output: goals };
}

export function goalsIncompatible(dropped: GoalDescriptor[], framework: string): LogMessage {
  return {
    input: 'Feature compatibility',
    output: `${capitalize(goalNames(dropped))} not supported for ${framework} — continuing without ${goalFeatures(dropped)}`,
  };
}
