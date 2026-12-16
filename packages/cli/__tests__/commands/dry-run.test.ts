import { capturePublished, server } from '@spotify-confidence/testing';
import { prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { resetTelemetry } from '@spotify-confidence/core';
import { withCommandTelemetry } from '@utils/telemetry.js';
import { captureOutput } from '../helpers/capture.js';
import { runCli as run } from '../helpers/run-command.js';

afterEach(() => {
  vi.unstubAllEnvs();
  resetTelemetry();
});

describe('--dry-run', () => {
  it('sends no telemetry', async () => {
    // Arrange
    vi.stubEnv('CONFIDENCE_TELEMETRY', 'true');
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    const published = capturePublished();
    server.use(published.handler);

    // Act
    await withCommandTelemetry(() => run(['flags', 'create', 'dark-mode', '--dry-run']));

    // Assert
    expect(published.bodies).toEqual([]);
  });

  it('leaves telemetry on for commands that are not dry-runs', async () => {
    // Arrange
    vi.stubEnv('CONFIDENCE_TELEMETRY', 'true');
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    const published = capturePublished();
    server.use(published.handler);

    // Act
    await withCommandTelemetry(() => run(['flags', 'list']));

    // Assert
    expect(published.bodies).not.toEqual([]);
  });
});
