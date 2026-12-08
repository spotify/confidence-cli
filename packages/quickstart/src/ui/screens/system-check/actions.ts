import type { PromptOption } from '../../components/PromptPanel.js';

export type FailAction = 'retry' | 'quit';
export type WarnAction = 'continue' | FailAction;

export const FAIL_OPTIONS: PromptOption<FailAction>[] = [
  { label: 'Retry', value: 'retry' },
  { label: 'Quit', value: 'quit' },
];

export const WARN_OPTIONS: PromptOption<WarnAction>[] = [
  { label: 'Continue without it', value: 'continue' },
  ...FAIL_OPTIONS,
];
