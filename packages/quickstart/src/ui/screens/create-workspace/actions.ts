import type { LoginMethod } from '@spotify-confidence/core';
import type { Region } from '@spotify-confidence/shared-kernel';
import type { PromptOption } from '../../components/PromptPanel.js';

export const REGION_OPTIONS: PromptOption<Region>[] = [
  { label: 'Europe (EU)', value: 'EU' },
  { label: 'United States (US)', value: 'US' },
];

export const LOGIN_METHOD_OPTIONS: PromptOption<LoginMethod>[] = [
  { label: 'Google and email/password', value: 'both' },
  { label: 'Google only', value: 'google' },
  { label: 'Email/password only', value: 'password' },
];

export type VerifyAction = 'verified' | 'quit';

export const VERIFY_OPTIONS: PromptOption<VerifyAction>[] = [
  { label: "I've verified my email", value: 'verified' },
  { label: 'Quit', value: 'quit' },
];

export type FailAction = 'retry' | 'quit';

export const FAIL_OPTIONS: PromptOption<FailAction>[] = [
  { label: 'Try again', value: 'retry' },
  { label: 'Quit', value: 'quit' },
];
