import { describe, it, expect, afterEach } from 'bun:test';
import { capturePublished, server } from '@spotify-confidence/testing';
import { prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { resetTelemetry } from '@spotify-confidence/core';
import { flushTelemetry } from '@utils/telemetry.js';
import { captureOutput } from '../helpers/capture.js';
import { runCli as run } from '../helpers/run-command.js';
import { stubEnv } from '@spotify-confidence/testing/mocks';

afterEach(() => {
  resetTelemetry();
});

describe('--dry-run', () => {
  it('sends no telemetry', async () => {
    // Arrange
    stubEnv('CONFIDENCE_TELEMETRY', 'true');
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    const published = capturePublished();
    server.use(published.handler);

    // Act
    await run(['flags', 'create', 'dark-mode', '--dry-run']);
    await flushTelemetry();

    // Assert
    expect(published.bodies).toEqual([]);
  });

  it('leaves telemetry on for commands that are not dry-runs', async () => {
    // Arrange
    stubEnv('CONFIDENCE_TELEMETRY', 'true');
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    const published = capturePublished();
    server.use(published.handler);

    // Act
    await run(['flags', 'list']);
    await flushTelemetry();

    // Assert
    expect(published.bodies).not.toEqual([]);
  });
});
