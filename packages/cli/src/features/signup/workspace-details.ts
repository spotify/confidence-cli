import confirm from '@inquirer/confirm';
import input from '@inquirer/input';
import select from '@inquirer/select';
import {
  isLoginIdAvailable,
  isValidLoginId,
  LOGIN_ID_RULES,
  suggestLoginIds,
  type LoginMethod,
  type NewAccount,
} from '@spotify-confidence/core';
import { REGIONS, type Region } from '@spotify-confidence/shared-kernel';
import { message } from '@output/index.js';

export const LOGIN_METHODS: LoginMethod[] = ['google', 'password', 'both'];

const DISPLAY_NAME_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} -]{2,31}$/u;
const DISPLAY_NAME_RULES =
  '3-32 characters: letters, digits, spaces and hyphens, starting with a letter or digit.';

/** Workspace details given as flags; any can be missing. */
export type WorkspaceFlags = Partial<Omit<NewAccount, 'allowedLoginEmailDomains'>> & {
  allowedLoginEmailDomains?: string[];
};

export function readWorkspaceFlags(argv: Record<string, unknown>): WorkspaceFlags {
  const domains = argv['allowed-domains'] as string[] | undefined;
  return {
    loginId: argv.workspace as string | undefined,
    displayName: argv['display-name'] as string | undefined,
    region: argv.region as Region | undefined,
    loginMethod: argv['login-method'] as LoginMethod | undefined,
    adminEmail: argv['admin-email'] as string | undefined,
    allowedLoginEmailDomains: domains?.map(normalizeDomain).filter(Boolean),
  };
}

/** Problems with the given flags, checked before opening the browser. */
export function validateWorkspaceFlags(flags: WorkspaceFlags, interactive: boolean): string[] {
  const problems: string[] = [];
  if (flags.loginId !== undefined && !isValidLoginId(flags.loginId)) {
    problems.push(`--workspace: ${LOGIN_ID_RULES}`);
  }
  if (flags.displayName !== undefined && !DISPLAY_NAME_PATTERN.test(flags.displayName)) {
    problems.push(`--display-name: ${DISPLAY_NAME_RULES}`);
  }
  if (!interactive) {
    const missing = (
      [
        ['workspace', flags.loginId],
        ['display-name', flags.displayName],
        ['region', flags.region],
        ['login-method', flags.loginMethod],
      ] as const
    ).filter(([, value]) => value === undefined);
    for (const [flag] of missing) problems.push(`--${flag} is required without a terminal`);
  }
  return problems;
}

function fromFlags(flags: WorkspaceFlags, email: string | undefined): NewAccount {
  const { loginId, displayName, region, loginMethod } = flags;
  if (!loginId || !displayName || !region || !loginMethod) {
    throw new Error(
      'Missing workspace details. Pass --workspace, --display-name, --region and --login-method.',
    );
  }
  const adminEmail = flags.adminEmail ?? email;
  if (!adminEmail) throw new Error('Could not read your email. Pass --admin-email.');
  return {
    loginId,
    displayName,
    region,
    loginMethod,
    adminEmail,
    allowedLoginEmailDomains: flags.allowedLoginEmailDomains,
  };
}

function normalizeDomain(domain: string): string {
  return domain.trim().replace(/^@/, '').toLowerCase();
}

async function validateLoginId(loginId: string): Promise<true | string> {
  if (!isValidLoginId(loginId)) return LOGIN_ID_RULES;
  return (await isLoginIdAvailable(loginId)) ? true : `"${loginId}" is taken. Try another name.`;
}

export function askLoginId(email: string | undefined, rejected?: string): Promise<string> {
  const [suggestion] = suggestLoginIds(email ?? '').filter((id) => id !== rejected);
  return input({
    message: 'Workspace name (unique, used in URLs and to log in):',
    default: suggestion,
    validate: validateLoginId,
  });
}

export function askAdminEmail(defaultEmail: string | undefined): Promise<string> {
  return input({
    message: 'Admin email (must be a work email):',
    default: defaultEmail,
    validate: (value) => value.includes('@') || 'Enter an email address.',
  });
}

/** Fills in the details missing from `flags`, asking in the terminal when `interactive`. */
export async function collectWorkspaceDetails(opts: {
  flags: WorkspaceFlags;
  email: string | undefined;
  interactive: boolean;
}): Promise<NewAccount> {
  const { flags, email, interactive } = opts;
  if (!interactive) return fromFlags(flags, email);

  message('\nSet up your workspace.');
  const loginId = flags.loginId ?? (await askLoginId(email));
  const displayName =
    flags.displayName ??
    (await input({
      message: 'Display name (usually your company name):',
      validate: (value) => DISPLAY_NAME_PATTERN.test(value) || DISPLAY_NAME_RULES,
    }));
  const region =
    flags.region ??
    (await select<Region>({
      message: 'Where should your data be stored? This cannot be changed later.',
      choices: REGIONS.map((value) => ({
        value,
        name: value === 'EU' ? 'EU (Europe)' : 'US (United States)',
      })),
    }));
  const loginMethod =
    flags.loginMethod ??
    (await select<LoginMethod>({
      message: 'How should people log in to your workspace?',
      choices: [
        { value: 'google', name: 'Google' },
        { value: 'password', name: 'Email and password' },
        { value: 'both', name: 'Both' },
      ],
    }));
  const adminEmail = flags.adminEmail ?? (await askAdminEmail(email));
  const allowedLoginEmailDomains = flags.allowedLoginEmailDomains ?? (await askAllowedDomains());

  return { loginId, displayName, region, loginMethod, adminEmail, allowedLoginEmailDomains };
}

async function askAllowedDomains(): Promise<string[]> {
  const restrict = await confirm({
    message: 'Only allow logins from specific email domains?',
    default: false,
  });
  if (!restrict) return [];
  const answer = await input({ message: 'Allowed domains, comma-separated (e.g. acme.com):' });
  return answer.split(',').map(normalizeDomain).filter(Boolean);
}
