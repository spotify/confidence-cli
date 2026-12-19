import { describe, it, expect, afterEach, mock } from 'bun:test';
import { stubEnv } from '@spotify-confidence/testing/mocks';

// Keep the real command and telemetry initialization, without opening a terminal UI.
const realInk = { ...(await import('ink')) };
mock.module('ink', () => {
  const actual = realInk;
  return {
    ...actual,
    render: () => ({ waitUntilExit: () => Promise.resolve() }),
  };
});

const { defaultCommand } = await import('#commands/default.js');
const { isTelemetryEnabled, resetTelemetry } = await import('@spotify-confidence/core');

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  process.exitCode = undefined;
  resetTelemetry();
});

describe('when starting the wizard', () => {
  it('honors the telemetry opt-out even when enabled by the environment', async () => {
    stubEnv('CONFIDENCE_TELEMETRY', 'true');
    const sut = defaultCommand;

    await sut.handler({ telemetry: false } as never);

    expect(isTelemetryEnabled()).toBe(false);
  });

  it('preserves the environment opt-out with the default CLI value', async () => {
    stubEnv('CONFIDENCE_TELEMETRY', 'false');
    const sut = defaultCommand;

    await sut.handler({ telemetry: true } as never);

    expect(isTelemetryEnabled()).toBe(false);
  });

  it('preserves enabled telemetry when no opt-out is requested', async () => {
    stubEnv('CONFIDENCE_TELEMETRY', 'true');
    const sut = defaultCommand;

    await sut.handler({ telemetry: true } as never);

    expect(isTelemetryEnabled()).toBe(true);
  });

  it('rejects an invalid --profile before starting the TUI', async () => {
    const stderr = vi.spyOn(console, 'error').mockImplementation(() => {});
    const sut = defaultCommand;

    await sut.handler({ profile: 'Bad Profile' } as never);

    expect(stderr.mock.calls).toEqual([[expect.stringContaining('Invalid profile name')]]);
    expect(process.exitCode).toBe(1);
  });
});
