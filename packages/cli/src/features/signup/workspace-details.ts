import input from '@inquirer/input';
import select from '@inquirer/select';
import {
  DISPLAY_NAME_RULES,
  isValidDisplayName,
  suggestCompanyWebsite,
  type NewAccount,
} from '@spotify-confidence/core';
import { REGION_LABELS, REGIONS, type Region } from '@spotify-confidence/shared-kernel';
import { error } from '@output/index.js';

export type WorkspaceFlags = Partial<NewAccount>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidWebsite(value: string): boolean {
  return /^(https?:\/\/)?[^\s/]+\.[^\s/]+(\/\S*)?$/i.test(value.trim());
}

export function readWorkspaceFlags(argv: Record<string, unknown>): WorkspaceFlags {
  return {
    displayName: argv['display-name'] as string | undefined,
    region: argv.region as Region | undefined,
    adminEmail: argv['admin-email'] as string | undefined,
    companyWebsite: argv.website as string | undefined,
  };
}

export function validateWorkspaceFlags(flags: WorkspaceFlags, interactive: boolean): string[] {
  const problems: string[] = [];
  if (flags.displayName !== undefined && !isValidDisplayName(flags.displayName)) {
    problems.push(`--display-name: ${DISPLAY_NAME_RULES}`);
  }
  if (flags.companyWebsite !== undefined && !isValidWebsite(flags.companyWebsite)) {
    problems.push('--website: use a domain or URL, for example acme.com');
  }
  if (flags.adminEmail !== undefined && !EMAIL_PATTERN.test(flags.adminEmail)) {
    problems.push('--admin-email: use an email address');
  }
  if (!interactive) {
    if (flags.displayName === undefined) {
      problems.push('--display-name is required without a terminal');
    }
    if (flags.region === undefined) problems.push('--region is required without a terminal');
  }
  return problems;
}

/** Fills in the details missing from `flags`, asking in the terminal. */
export async function collectWorkspaceDetails(
  flags: WorkspaceFlags,
  email: string | undefined,
): Promise<NewAccount> {
  const admin = flags.adminEmail ? { adminEmail: flags.adminEmail } : {};
  const suggested = flags.companyWebsite ?? suggestCompanyWebsite(flags.adminEmail ?? email);
  if (flags.displayName && flags.region) {
    return {
      displayName: flags.displayName,
      region: flags.region,
      ...admin,
      ...website(suggested),
    };
  }
  error('\nSet up your workspace.');
  const displayName =
    flags.displayName ??
    (
      await input(
        {
          message: 'Workspace name (usually your company name):',
          validate: (value) => isValidDisplayName(value.trim()) || DISPLAY_NAME_RULES,
        },
        { output: process.stderr },
      )
    ).trim();
  const companyWebsite =
    flags.companyWebsite ??
    (await input(
      {
        message: "Your company's website (optional, helps Confidence learn your product):",
        default: suggested,
        validate: (value) =>
          !value.trim() || isValidWebsite(value) || 'Use a domain or URL, for example acme.com',
      },
      { output: process.stderr },
    ));
  const region =
    flags.region ??
    (await select<Region>(
      {
        message: "Where should your data be stored? This can't be changed later.",
        choices: REGIONS.map((value) => ({ value, name: REGION_LABELS[value] })),
      },
      { output: process.stderr },
    ));
  return { displayName, region, ...admin, ...website(companyWebsite) };
}

function website(value: string | undefined): Pick<NewAccount, 'companyWebsite'> {
  const trimmed = value?.trim();
  return trimmed ? { companyWebsite: trimmed } : {};
}
