import { capturePublished, server } from '@spotify-confidence/testing';
import { createConfigDir } from '@spotify-confidence/testing/scaffold';
import { resetTelemetry } from '@spotify-confidence/core';
import { flushTelemetry, trackCommandResult } from '@utils/telemetry.js';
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

async function sentPayloads(): Promise<Record<string, string>[]> {
  await flushTelemetry();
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
    trackCommandResult();

    expect(await sentPayloads()).toEqual([]);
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
    // Arrange
    using _config = createConfigDir();
    using _output = captureOutput();
    vi.stubEnv('CONFIDENCE_TELEMETRY', 'true');

    // Act
    await run(['config', 'list']);
    trackCommandResult();

    // Assert
    const result = (await sentPayloads()).find((p) => p.action === 'completed');
    expect(result).toMatchObject({ step: 'config.list', completion: 'done' });
    expect(Number(result?.step_duration_s)).toBeGreaterThanOrEqual(0);
  });

  it('sends that it failed, with the error class but not its message', async () => {
    // Arrange
    using _config = createConfigDir();
    using _output = captureOutput();
    vi.stubEnv('CONFIDENCE_TELEMETRY', 'true');
    class SecretLeakError extends Error {}

    // Act
    await run(['config', 'list']);
    trackCommandResult({ error: new SecretLeakError('token=abc') });

    // Assert
    const result = (await sentPayloads()).find((p) => p.action === 'failed');
    expect(result).toMatchObject({ step: 'config.list', errors: 'SecretLeakError' });
    expect(JSON.stringify(published.bodies)).not.toContain('token=abc');
  });

  it('counts a non-zero exit code as a failure', async () => {
    // Arrange
    using _config = createConfigDir();
    using _output = captureOutput();
    vi.stubEnv('CONFIDENCE_TELEMETRY', 'true');

    // Act
    await run(['config', 'get', 'not-a-key']);
    trackCommandResult();

    // Assert
    const result = (await sentPayloads()).find((p) => p.action === 'failed');
    expect(result).toMatchObject({ step: 'config.get', errors: 'exit-code-1' });
  });
});
