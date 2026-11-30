import { execFile } from '../../exec/exec.js';
import { checkCli } from '../cli-version.js';

export async function prepare(): Promise<void> {
  await checkCli({
    bin: 'cursor',
    versionArgs: ['-v'],
    minVersion: [3, 19, 7],
    notFoundMessage: 'Cursor CLI not found. Install Cursor from: https://cursor.com',
    outdatedMessage: (min, found) =>
      `Cursor ${min} or later is required (found ${found}).\nUpdate Cursor to the latest version from: https://cursor.com`,
  });

  try {
    await execFile('cursor', ['agent', 'status']);
  } catch {
    await execFile('cursor', ['agent', 'login']);
  }
}
