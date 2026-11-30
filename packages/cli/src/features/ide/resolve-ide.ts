import select from '@inquirer/select';
import type { IdeId } from '@spotify-confidence/shared-kernel';
import {
  getConfigValue,
  setConfigValue,
  getIntegrations,
  isInteractive,
} from '@spotify-confidence/core';

function ideIds(): IdeId[] {
  return getIntegrations().map((i) => i.id);
}

export async function resolveIde(explicit?: string): Promise<IdeId> {
  if (explicit) return validateIdeId(explicit);

  const saved = getConfigValue('ide') as string | undefined;
  if (saved) return validateIdeId(saved);

  return promptForIde();
}

function validateIdeId(value: string): IdeId {
  const ids = ideIds();
  if (!ids.includes(value as IdeId)) {
    throw new Error(`Unsupported IDE "${value}". Valid options: ${ids.join(', ')}`);
  }
  return value as IdeId;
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
