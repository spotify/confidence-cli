import { capitalize } from '@spotify-confidence/core';
import { PromptPanel } from '../../../components/PromptPanel.js';
import { useQuit } from '../../../hooks/useQuit.js';
import { goalFeatures, goalNames } from '../../../lib/goals.js';
import type { GoalSelection } from '../useGoalSelection.js';
import { type IncompatibleAction, incompatibleOptions } from '../actions.js';

type IncompatiblePromptProps = {
  goalSelection: GoalSelection;
};

export function IncompatiblePrompt({ goalSelection }: IncompatiblePromptProps) {
  const quit = useQuit();
  const { incompatible, compatibleGoals } = goalSelection;
  const options = incompatibleOptions(goalFeatures(incompatible), compatibleGoals.length > 0);

  function handleSelect(value: IncompatibleAction) {
    if (value === 'continue') {
      goalSelection.continueWithCompatibleGoals();
    } else {
      quit(1);
    }
  }

  return (
    <PromptPanel
      mode="select"
      status={`${capitalize(goalNames(incompatible))} are not available for this SDK.`}
      options={options}
      onSelect={handleSelect}
    />
  );
}
