import { SDK_OPTIONS, type SdkOption } from '@spotify-confidence/core';

export const SDK_PROMPT_OPTIONS: { label: string; value: string }[] = SDK_OPTIONS.map((sdk) => ({
  label: sdk.label,
  value: sdk.id,
}));

export function findSdk(id: string): SdkOption | undefined {
  return SDK_OPTIONS.find((s) => s.id === id);
}
