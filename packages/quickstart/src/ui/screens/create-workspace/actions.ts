import { REGION_LABELS, REGIONS, type Region } from '@spotify-confidence/shared-kernel';
import type { PromptOption } from '../../components/PromptPanel.js';

export const REGION_OPTIONS: PromptOption<Region>[] = REGIONS.map((value) => ({
  label: REGION_LABELS[value],
  value,
}));

export type VerifyAction = 'verified' | 'quit';

export const VERIFY_OPTIONS: PromptOption<VerifyAction>[] = [
  { label: "I've verified my email", value: 'verified' },
  { label: 'Quit', value: 'quit' },
];

export type ExistingAction = 'sign-in' | 'create';

export const EXISTING_OPTIONS: PromptOption<ExistingAction>[] = [
  { label: 'Sign in to it', value: 'sign-in' },
  { label: 'Create a new workspace', value: 'create' },
];

export type FailAction = 'retry' | 'quit';

export const FAIL_OPTIONS: PromptOption<FailAction>[] = [
  { label: 'Try again', value: 'retry' },
  { label: 'Quit', value: 'quit' },
];
