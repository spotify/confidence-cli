import { PromptPanel } from '../../../components/PromptPanel.js';
import type { IdeId } from '@spotify-confidence/shared-kernel';
import { ideSelectOptions } from '../actions.js';

type DefaultPromptProps = {
  onSelect: (value: IdeId) => void;
};

export function DefaultPrompt({ onSelect }: DefaultPromptProps) {
  return (
    <PromptPanel
      mode="select"
      status="Which CLI agent would you like to use?"
      options={ideSelectOptions()}
      onSelect={onSelect}
    />
  );
}
