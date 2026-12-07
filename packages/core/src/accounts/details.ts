const DISPLAY_NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9 -]{1,19}[a-zA-Z0-9]$/;

export const DISPLAY_NAME_RULES =
  '3-21 characters: letters, digits, spaces and hyphens, starting with a letter and ending with a letter or digit.';

export function isValidDisplayName(displayName: string): boolean {
  return DISPLAY_NAME_PATTERN.test(displayName);
}
