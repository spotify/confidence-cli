import select from '@inquirer/select';
import type { IdeId } from '@spotify-confidence/shared-kernel';
import {
  getConfigValue,
  setConfigValue,
  getIntegrations,
  isIdeId,
  isInteractive,
} from '@spotify-confidence/core';

function ideIds(): IdeId[] {
  return getIntegrations().map((i) => i.id);
}

export async function resolveIde(explicit?: string): Promise<IdeId> {
  if (explicit) return validateIdeId(explicit);

  const saved = getConfigValue('ide');
  if (saved) return validateIdeId(saved);

  return promptForIde();
}

function validateIdeId(value: string): IdeId {
  if (!isIdeId(value)) {
    throw new Error(`Unsupported IDE "${value}". Valid options: ${ideIds().join(', ')}`);
  }
  return value;
}

async function promptForIde(): Promise<IdeId> {
  if (!isInteractive()) {
    throw new Error(`No IDE configured. Pass --ide (${ideIds().join(', ')}) or run interactively.`);
  }

  const chosen = await select({
    message: 'Which AI coding agent are you using?',
    choices: getIntegrations().map((i) => ({ name: i.name, value: i.id })),
  });

  setConfigValue('ide', chosen);

  return chosen;
}
