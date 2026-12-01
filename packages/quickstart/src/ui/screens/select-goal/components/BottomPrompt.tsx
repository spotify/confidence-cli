import { PromptPanel } from '../../../components/PromptPanel.js';
import type { GoalSelection } from '../useGoalSelection.js';
import { goalOptionsFor } from '../actions.js';

type GoalSelectionProps = {
  goalSelection: GoalSelection;
};

export function BottomPrompt({ goalSelection }: GoalSelectionProps) {
  return (
    <PromptPanel
      mode="multi-select"
      status="Choose one or more features to set up:"
      options={goalOptionsFor(goalSelection.framework)}
      onSubmit={goalSelection.submitGoals}
    />
  );
}
