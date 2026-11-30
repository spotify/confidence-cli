import { getConfigValue } from '@spotify-confidence/core';
import { createConfigDir } from '@spotify-confidence/testing/scaffold';
import { configCommand } from '@commands/config.js';
import { captureOutput } from '../helpers/capture.js';
import { createRunner } from '../helpers/run-command.js';

const run = createRunner(configCommand);

describe('--dry-run', () => {
  it('prints payload and skips config set', async () => {
    using _config = createConfigDir();
    using output = captureOutput();

    await run(['config', 'set', 'project', 'my-project', '--dry-run']);

    const parsed = JSON.parse(output.stdout);
    expect(parsed.action).toBe('set');
    expect(parsed.key).toBe('project');
    expect(parsed.value).toBe('my-project');
    expect(getConfigValue('project')).toBeUndefined();
  });

  it('prints payload and skips config reset', async () => {
    using _config = createConfigDir({ project: 'my-project' });
    using output = captureOutput();

    await run(['config', 'reset', '--dry-run']);

    const parsed = JSON.parse(output.stdout);
    expect(parsed.action).toBe('reset');
    expect(getConfigValue('project')).toBe('my-project');
  });
});
