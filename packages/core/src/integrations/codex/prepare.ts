import { execFile } from '../../exec/exec.js';
import { checkCli } from '../cli-version.js';

export async function prepare(): Promise<void> {
  await checkCli({
    bin: 'codex',
    versionArgs: ['--version'],
    minVersion: [0, 146, 0],
    notFoundMessage: 'Codex CLI not found. Install it from: https://codex.openai.com',
    outdatedMessage: (min, found) =>
      `Codex CLI ${min} or later is required (found ${found}).\nUpdate with: npm update -g @openai/codex`,
  });

  try {
    await execFile('codex', ['login', 'status']);
  } catch {
    throw new Error("You're not logged in to Codex. Run `codex login` first.");
  }
}
