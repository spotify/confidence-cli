import {
  clientContext,
  extractLoginIdentity,
  flush,
  getTelemetry,
  initTelemetry,
  isTelemetryEnabled,
  loadValidToken,
} from '@spotify-confidence/core';

import { isDryRun } from './dry-run.js';

const COMMAND_EVENT_DEFINITION = 'eventDefinitions/cli-command';

type RunningCommand = { command: string; startedAt: number; profile?: string };

let running: RunningCommand | undefined;

export function telemetryMiddleware(argv: {
  telemetry: boolean;
  _: (string | number)[];
  'dry-run'?: boolean;
  profile?: string;
}): void {
  if (isDryRun(argv)) return;
  if (!isTelemetryEnabled() || argv.telemetry === false) return;
  initTelemetry({ source: 'cli' });

  const command = argv._.join('.') || 'unknown';
  getTelemetry().track({ step: command, action: 'invoked' });
  running = { command, startedAt: performance.now(), profile: argv.profile };
}

function finishCommand(threw: boolean): void {
  if (!running) return;
  const { command, startedAt, profile } = running;
  running = undefined;
  const { token } = loadValidToken(profile);
  const { account, identity } = token ? extractLoginIdentity(token) : {};
  getTelemetry().trackEvent(COMMAND_EVENT_DEFINITION, {
    command,
    outcome: threw || process.exitCode ? 'failure' : 'success',
    duration_ms: Math.round(performance.now() - startedAt),
    ...clientContext(),
    ...(account ? { account } : {}),
    ...(identity ? { identity } : {}),
  });
}

export { flush as flushTelemetry };

/** Runs the CLI, then reports how the command the middleware started ended and sends telemetry. */
export async function withCommandTelemetry(run: () => Promise<unknown>): Promise<void> {
  let threw = false;
  try {
    await run();
  } catch (err) {
    threw = true;
    throw err;
  } finally {
    finishCommand(threw);
    await flush();
  }
}
