import type { IdeId } from '@spotify-confidence/shared-kernel';
import { getOfferedIntegrations, pickerLabel } from '@spotify-confidence/core';
import type { PromptOption } from '../../components/PromptPanel.js';

export function ideSelectOptions(): PromptOption<IdeId>[] {
  return getOfferedIntegrations().map((i) => ({ label: pickerLabel(i), value: i.id }));
}

export type ErrorAction = 'retry' | 'exit';

export const ERROR_OPTIONS: PromptOption<ErrorAction>[] = [
  { label: 'Retry', value: 'retry' },
  { label: 'Exit', value: 'exit' },
];
