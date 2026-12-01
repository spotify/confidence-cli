import { SDK_OPTIONS } from '@spotify-confidence/core';

export { findSdk } from '@spotify-confidence/core';

export const SDK_PROMPT_OPTIONS: { label: string; value: string }[] = SDK_OPTIONS.map((sdk) => ({
  label: sdk.label,
  value: sdk.id,
}));
