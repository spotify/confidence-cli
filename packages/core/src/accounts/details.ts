const DISPLAY_NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9 -]{1,19}[a-zA-Z0-9]$/;

export const DISPLAY_NAME_RULES =
  '3-21 characters: letters, digits, spaces and hyphens, starting with a letter and ending with a letter or digit.';

// Matches the web app's signup, which doesn't suggest these as company websites.
const FREE_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'hotmail.com',
  'outlook.com',
  'live.com',
  'msn.com',
  'icloud.com',
  'me.com',
  'aol.com',
  'protonmail.com',
  'proton.me',
]);

/** The email's domain, unless it is a free email provider's. */
export function suggestCompanyWebsite(email: string | undefined): string | undefined {
  const domain = email?.includes('@') ? email.split('@').at(-1)?.trim().toLowerCase() : undefined;
  return domain && !FREE_EMAIL_DOMAINS.has(domain) ? domain : undefined;
}

export function isValidDisplayName(displayName: string): boolean {
  return DISPLAY_NAME_PATTERN.test(displayName);
}
