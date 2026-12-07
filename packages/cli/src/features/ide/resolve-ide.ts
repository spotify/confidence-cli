import select from '@inquirer/select';
import type { IdeId } from '@spotify-confidence/shared-kernel';
import {
  readSavedIde,
  setConfigValue,
  getIdeIds,
  getOfferedIntegrations,
  isIdeId,
  isInteractive,
} from '@spotify-confidence/core';

export async function resolveIde(explicit?: string): Promise<IdeId> {
  if (explicit) return validateIdeId(explicit);

  return readSavedIde() ?? promptForIde();
}

function validateIdeId(value: string): IdeId {
  if (!isIdeId(value)) {
    throw new Error(`Unsupported IDE "${value}". Valid options: ${getIdeIds().join(', ')}`);
  }
  return value;
}

async function promptForIde(): Promise<IdeId> {
  if (!isInteractive()) {
    throw new Error(
      `No IDE configured. Pass --ide (${getIdeIds().join(', ')}) or run interactively.`,
    );
  }

  const chosen = await select({
    message: 'Which AI coding agent are you using?',
    choices: getOfferedIntegrations().map((i) => ({ name: i.label, value: i.id })),
  });

  setConfigValue('ide', chosen);

  return chosen;
}
