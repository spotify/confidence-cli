import { PromptPanel } from '../../../components/PromptPanel.js';
import type { IdeId } from '@spotify-confidence/shared-kernel';
import type { IdeIntegration } from '@spotify-confidence/core';
import { ideSelectOptions } from '../actions.js';

type DefaultPromptProps = {
  offered: IdeIntegration[];
  onSelect: (value: IdeId) => void;
};

export function DefaultPrompt({ offered, onSelect }: DefaultPromptProps) {
  return (
    <PromptPanel
      mode="select"
      status="Which CLI agent would you like to use?"
      options={ideSelectOptions(offered)}
      onSelect={onSelect}
    />
  );
}
