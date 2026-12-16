import input from '@inquirer/input';
import select from '@inquirer/select';
import { DISPLAY_NAME_RULES, isValidDisplayName, type NewAccount } from '@spotify-confidence/core';
import { REGION_LABELS, REGIONS, type Region } from '@spotify-confidence/shared-kernel';
import { error } from '@output/index.js';

export type WorkspaceFlags = Partial<NewAccount>;

export function readWorkspaceFlags(argv: Record<string, unknown>): WorkspaceFlags {
  return {
    displayName: argv['display-name'] as string | undefined,
    region: argv.region as Region | undefined,
    adminEmail: argv['admin-email'] as string | undefined,
  };
}

export function validateWorkspaceFlags(flags: WorkspaceFlags, interactive: boolean): string[] {
  const problems: string[] = [];
  if (flags.displayName !== undefined && !isValidDisplayName(flags.displayName)) {
    problems.push(`--display-name: ${DISPLAY_NAME_RULES}`);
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
export async function collectWorkspaceDetails(flags: WorkspaceFlags): Promise<NewAccount> {
  const admin = flags.adminEmail ? { adminEmail: flags.adminEmail } : {};
  if (flags.displayName && flags.region) {
    return { displayName: flags.displayName, region: flags.region, ...admin };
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
  const region =
    flags.region ??
    (await select<Region>(
      {
        message: "Where should your data be stored? This can't be changed later.",
        choices: REGIONS.map((value) => ({ value, name: REGION_LABELS[value] })),
      },
      { output: process.stderr },
    ));
  return { displayName, region, ...admin };
}
