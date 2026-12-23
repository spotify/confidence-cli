import { capturePublished, server } from '@spotify-confidence/testing';
import { createConfigDir } from '@spotify-confidence/testing/scaffold';
import { initTelemetry, resetTelemetry } from '@spotify-confidence/core';
import { buildCli } from '@commands/root.js';
import { runTracked } from '@utils/telemetry.js';
import { captureOutput } from '../helpers/capture.js';
import { runCli as run } from '../helpers/run-command.js';

type PublishedBatch = { events: { payload: Record<string, string> }[] };

const published = capturePublished('EU');

beforeEach(() => {
  published.bodies.length = 0;
  server.use(published.handler);
});

afterEach(() => {
  resetTelemetry();
  vi.unstubAllEnvs();
});

function sentPayloads(): Record<string, string>[] {
  return (published.bodies as PublishedBatch[]).flatMap((b) => b.events.map((e) => e.payload));
}

describe('telemetry status', () => {
  it('says telemetry is off because DO_NOT_TRACK is set', async () => {
    using _config = createConfigDir();
    using output = captureOutput();
    vi.stubEnv('DO_NOT_TRACK', '1');

    await run(['telemetry', 'status', '--json']);

    expect(JSON.parse(output.stdout).data).toEqual({ enabled: false, reason: 'do-not-track' });
  });

  it('says telemetry is off because --no-telemetry was passed', async () => {
    using _config = createConfigDir();
    using output = captureOutput();
    vi.stubEnv('CONFIDENCE_TELEMETRY', 'true');

    await run(['telemetry', 'status', '--no-telemetry', '--json']);

    expect(JSON.parse(output.stdout).data).toEqual({ enabled: false, reason: 'flag' });
  });
});

describe('telemetry disable', () => {
  it('saves the choice for later runs', async () => {
    using config = createConfigDir();
    using _output = captureOutput();

    await run(['telemetry', 'disable']);

    expect(config.readConfig()).toMatchObject({ telemetry: 'false' });
  });

  it('sends no event of its own', async () => {
    using _config = createConfigDir();
    using _output = captureOutput();
    vi.stubEnv('CONFIDENCE_TELEMETRY', 'true');

    await run(['telemetry', 'disable']);

    expect(sentPayloads()).toEqual([]);
  });

  it('says when an environment variable still keeps telemetry on', async () => {
    using _config = createConfigDir();
    using output = captureOutput();
    vi.stubEnv('CONFIDENCE_TELEMETRY', 'true');

    await run(['telemetry', 'disable']);

    expect(output.stdout).toContain('still on here: CONFIDENCE_TELEMETRY is set');
  });
});

describe('when a command finishes', () => {
  it('sends that it completed, with its duration', async () => {
    using _config = createConfigDir();
    using _output = captureOutput();
    vi.stubEnv('CONFIDENCE_TELEMETRY', 'true');

    await run(['config', 'list']);

    const result = sentPayloads().find((p) => p.action === 'completed');
    expect(result).toMatchObject({ step: 'config.list', completion: 'done' });
    expect(Number(result?.step_duration_s)).toBeGreaterThanOrEqual(0);
  });

  it('sends that it failed, with the exit code', async () => {
    using _config = createConfigDir();
    using _output = captureOutput();
    vi.stubEnv('CONFIDENCE_TELEMETRY', 'true');

    await run(['config', 'get', 'not-a-key']);

    const result = sentPayloads().find((p) => p.action === 'failed');
    expect(result).toMatchObject({ step: 'config.get', errors: 'exit-code-1' });
  });

  it('sends the class of an error it throws, but not its message', async () => {
    // Arrange
    using _config = createConfigDir();
    using _output = captureOutput();
    vi.stubEnv('CONFIDENCE_TELEMETRY', 'true');
    class SecretLeakError extends Error {}
    const throwingCommand = () =>
      buildCli(['config', 'list'])
        .parseAsync()
        .then(() => {
          throw new SecretLeakError('token=abc');
        });

    // Act
    await runTracked(throwingCommand).catch(() => undefined);

    // Assert
    const result = sentPayloads().find((p) => p.action === 'failed');
    expect(result).toMatchObject({ step: 'config.list', errors: 'SecretLeakError' });
    expect(JSON.stringify(published.bodies)).not.toContain('token=abc');
  });

  it('sends that it was aborted when the user cancelled it', async () => {
    // Arrange
    using _config = createConfigDir();
    using _output = captureOutput();
    vi.stubEnv('CONFIDENCE_TELEMETRY', 'true');
    const cancelledCommand = () =>
      buildCli(['config', 'list'])
        .parseAsync()
        .then(() => {
          process.exitCode = 130;
        });

    // Act
    await runTracked(cancelledCommand);

    // Assert
    expect(sentPayloads().map((p) => p.action)).toEqual(['invoked', 'aborted']);
  });

  it('sends its result in the CLI session even after the wizard starts its own', async () => {
    // Arrange
    using _config = createConfigDir();
    using _output = captureOutput();
    vi.stubEnv('CONFIDENCE_TELEMETRY', 'true');
    const launchesWizard = () =>
      buildCli(['config', 'list'])
        .parseAsync()
        .then(() => initTelemetry({ source: 'wizard', sessionId: 'wizard-session' }));

    // Act
    await runTracked(launchesWizard);

    // Assert
    const [invoked, completed] = sentPayloads();
    expect(completed).toMatchObject({ skill: 'cli', session_id: invoked.session_id });
  });

  it('sends nothing with --no-telemetry', async () => {
    using _config = createConfigDir();
    using _output = captureOutput();
    vi.stubEnv('CONFIDENCE_TELEMETRY', 'true');

    await run(['config', 'list', '--no-telemetry']);

    expect(sentPayloads()).toEqual([]);
  });
});
