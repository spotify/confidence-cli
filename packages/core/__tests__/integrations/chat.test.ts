import { describe, it, expect, afterEach, spyOn } from 'bun:test';
import { spawnChat } from '@integrations/chat.js';
import { getIntegrations } from '@integrations/registry.js';
import { stubPathCommands } from '@spotify-confidence/testing/scaffold';
import { waitFor } from '@spotify-confidence/testing/async';

describe('spawnChat', () => {
  afterEach(() => {
    process.exitCode = undefined;
  });

  it('reports a missing CLI instead of crashing', async () => {
    const stderr = spyOn(process.stderr, 'write').mockReturnValue(true);

    spawnChat('confidence-test-missing-cli', [], { cwd: process.cwd() });

    await waitFor(() => {
      expect(stderr).toHaveBeenCalledWith(
        `Couldn't start confidence-test-missing-cli: the "confidence-test-missing-cli" command isn't on your PATH.\n`,
      );
    });
    expect(process.exitCode).toBe(1);
  });
});

describe.each(getIntegrations().map((i) => [i.name, i] as const))('%s', (_name, integration) => {
  afterEach(() => {
    process.exitCode = undefined;
  });

  it('is not installed when its CLI is missing from PATH', () => {
    using _path = stubPathCommands();

    expect(integration.isCliInstalled()).toBe(false);
  });

  it('is installed when its CLI is on PATH', () => {
    using _path = stubPathCommands(integration.cliCommand);

    expect(integration.isCliInstalled()).toBe(true);
  });

  it('reports a missing CLI when launching chat instead of crashing', async () => {
    using _path = stubPathCommands();
    const stderr = spyOn(process.stderr, 'write').mockReturnValue(true);

    integration.launchChat({ userPrompt: 'hi', cwd: process.cwd() });

    await waitFor(() => {
      expect(stderr).toHaveBeenCalledWith(
        expect.stringContaining(`"${integration.cliCommand}" command isn't on your PATH`),
      );
    });
    expect(process.exitCode).toBe(1);
  });
});
