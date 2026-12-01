import select from '@inquirer/select';
import type { IdeId } from '@spotify-confidence/shared-kernel';
import {
  readSavedIde,
  setConfigValue,
  getIntegrations,
  getOfferedIntegrations,
  pickerLabel,
  isIdeId,
  isInteractive,
} from '@spotify-confidence/core';

/** Every IDE `--ide` accepts; the interactive prompt offers only `getOfferedIntegrations()`. */
function ideIds(): IdeId[] {
  return getIntegrations().map((i) => i.id);
}

export async function resolveIde(explicit?: string): Promise<IdeId> {
  if (explicit) return validateIdeId(explicit);

  return readSavedIde() ?? promptForIde();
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
    choices: getOfferedIntegrations().map((i) => ({ name: pickerLabel(i), value: i.id })),
  });

  setConfigValue('ide', chosen);

  return chosen;
}
