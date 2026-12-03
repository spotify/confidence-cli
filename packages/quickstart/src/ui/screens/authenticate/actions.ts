import type { AuthMode } from '@spotify-confidence/shared-kernel';
import type { PromptOption } from '../../components/PromptPanel.js';

export type ExistingAction = 'use-existing' | AuthMode;

export const EXISTING_OPTIONS: PromptOption<ExistingAction>[] = [
  { label: 'Use existing account', value: 'use-existing' },
  { label: 'Log in to a different account', value: 'login' },
  { label: 'Create a new account', value: 'signup' },
];

export const CHOOSE_OPTIONS: PromptOption<AuthMode>[] = [
  { label: 'Log in to a Confidence account', value: 'login' },
  { label: 'Create a new Confidence account', value: 'signup' },
];

export type FailAction = 'retry' | 'quit';

export const FAIL_OPTIONS: PromptOption<FailAction>[] = [
  { label: 'Try again', value: 'retry' },
  { label: 'Quit', value: 'quit' },
];
