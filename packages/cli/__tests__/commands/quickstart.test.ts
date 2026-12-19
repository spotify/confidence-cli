import { runCli as run } from '../helpers/run-command.js';

const startTui = vi.fn<(opts: unknown) => Promise<void>>().mockResolvedValue(undefined);

vi.mock('@spotify-confidence/quickstart', () => ({ startTui: (opts: unknown) => startTui(opts) }));

describe('quickstart', () => {
  it('launches the wizard with the global and wizard options', async () => {
    await run(['quickstart', '--dry-run', '--no-telemetry', '--features', 'flags']);

    expect(startTui).toHaveBeenCalledWith(
      expect.objectContaining({
        dryRun: true,
        telemetry: false,
        goals: ['feature-flags'],
      }),
    );
  });

  it('pre-selects the feature of the command it was launched from', async () => {
    await run(['flags', 'setup', '--profile', 'staging']);

    expect(startTui).toHaveBeenCalledWith(
      expect.objectContaining({ dryRun: false, goals: ['feature-flags'], profile: 'staging' }),
    );
  });
});
