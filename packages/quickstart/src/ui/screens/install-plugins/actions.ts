import type { IdeId } from '@spotify-confidence/shared-kernel';
import { getIntegrations } from '@spotify-confidence/core';
import type { PromptOption } from '../../components/PromptPanel.js';

export const IDE_SELECT_OPTIONS: PromptOption<IdeId>[] = getIntegrations().map((i) => ({
  label: i.name,
  value: i.id,
}));

export type ErrorAction = 'retry' | 'exit';

export const ERROR_OPTIONS: PromptOption<ErrorAction>[] = [
  { label: 'Retry', value: 'retry' },
  { label: 'Exit', value: 'exit' },
];
