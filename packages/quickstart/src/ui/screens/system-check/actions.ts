import type { PromptOption } from '../../components/PromptPanel.js';

export type SystemCheckAction = 'continue' | 'retry' | 'quit';

export const RETRY_OR_QUIT: PromptOption<SystemCheckAction>[] = [
  { label: 'Retry', value: 'retry' },
  { label: 'Quit', value: 'quit' },
];

export const CONTINUE_RETRY_OR_QUIT: PromptOption<SystemCheckAction>[] = [
  { label: 'Continue without it', value: 'continue' },
  ...RETRY_OR_QUIT,
];
