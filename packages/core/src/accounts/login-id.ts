const LOGIN_ID_PATTERN = /^[a-z][a-z0-9-]{1,19}[a-z0-9]$/;

export const LOGIN_ID_RULES =
  '3-21 characters: lowercase letters, digits and hyphens, starting with a letter and ending with a letter or digit.';

export function isValidLoginId(loginId: string): boolean {
  return LOGIN_ID_PATTERN.test(loginId);
}

function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^[^a-z]+/, '')
    .replace(/-+/g, '-')
    .replace(/-+$/, '')
    .slice(0, 21)
    .replace(/-+$/, '');
}

/** Workspace name candidates derived from an email, e.g. `jane+x@acme.com` → `jane`, `jane-acme`, `acme-jane`. */
export function suggestLoginIds(email: string): string[] {
  const [local = '', domain = ''] = email.split('@');
  const name = slug(local.split('+')[0]);
  const company = slug(domain.split('.')[0]);
  const candidates = [name, `${name}-${company}`, `${company}-${name}`].map(slug);
  return [...new Set(candidates)].filter(isValidLoginId);
}
