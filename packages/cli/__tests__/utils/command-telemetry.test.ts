import { JWT_CLAIMS } from '@spotify-confidence/shared-kernel';
import { capturePublished, server } from '@spotify-confidence/testing';
import { prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { resetTelemetry } from '@spotify-confidence/core';
import { withCommandTelemetry } from '@utils/telemetry.js';
import { captureOutput } from '../helpers/capture.js';
import { runCli as run } from '../helpers/run-command.js';

type Published = { events: { event_definition: string; payload: Record<string, unknown> }[] };

function commandEvents(bodies: unknown[]) {
  return (bodies as Published[])
    .flatMap((b) => b.events)
    .filter((e) => e.event_definition === 'eventDefinitions/cli-command')
    .map((e) => e.payload);
}

beforeEach(() => {
  vi.stubEnv('CONFIDENCE_TELEMETRY', 'true');
  vi.stubEnv('DO_NOT_TRACK', '');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  process.exitCode = undefined;
  resetTelemetry();
});

describe('command telemetry', () => {
  it('reports the finished command with the account and identity of the login', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid', {
      [JWT_CLAIMS.accountName]: 'accounts/acme',
      [JWT_CLAIMS.identity]: 'identities/u123',
    });
    using _output = captureOutput();
    const published = capturePublished();
    server.use(published.handler);

    // Act
    await withCommandTelemetry(() => run(['config', 'list']));

    // Assert
    expect(commandEvents(published.bodies)).toEqual([
      expect.objectContaining({
        command: 'config.list',
        outcome: 'success',
        client: 'confidence-cli',
        account: 'accounts/acme',
        identity: 'identities/u123',
        duration_ms: expect.any(Number),
      }),
    ]);
  });

  it('leaves out the account and identity when nobody is logged in', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    using _output = captureOutput();
    const published = capturePublished();
    server.use(published.handler);

    // Act
    await withCommandTelemetry(() => run(['config', 'list']));

    // Assert
    const [event] = commandEvents(published.bodies);
    expect(event).not.toHaveProperty('account');
    expect(event).not.toHaveProperty('identity');
  });

  it('reports a failed command as a failure', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    using _output = captureOutput();
    const published = capturePublished();
    server.use(published.handler);

    // Act
    await withCommandTelemetry(() => run(['flags', 'list']));

    // Assert
    expect(commandEvents(published.bodies)).toEqual([
      expect.objectContaining({ command: 'flags.list', outcome: 'failure' }),
    ]);
  });

  it('reports a command that throws as a failure', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    const published = capturePublished();
    server.use(published.handler);

    // Act
    const sut = withCommandTelemetry(async () => {
      await run(['config', 'list']);
      throw new Error('boom');
    });

    // Assert
    await expect(sut).rejects.toThrow('boom');
    expect(commandEvents(published.bodies)).toEqual([
      expect.objectContaining({ command: 'config.list', outcome: 'failure' }),
    ]);
  });

  it('sends nothing when DO_NOT_TRACK is set', async () => {
    // Arrange
    vi.stubEnv('DO_NOT_TRACK', '1');
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    const published = capturePublished();
    server.use(published.handler);

    // Act
    await withCommandTelemetry(() => run(['config', 'list']));

    // Assert
    expect(published.bodies).toEqual([]);
  });

  it('prints events to stderr instead of sending them in log mode', async () => {
    // Arrange
    vi.stubEnv('CONFIDENCE_TELEMETRY', 'log');
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    const published = capturePublished();
    server.use(published.handler);
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);

    // Act
    await withCommandTelemetry(() => run(['config', 'list']));

    // Assert
    expect(published.bodies).toEqual([]);
    expect(stderr.mock.calls.map(([line]) => String(line)).join('')).toContain(
      '"event_definition":"eventDefinitions/cli-command"',
    );
  });
});
