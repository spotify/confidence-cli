import {
  initTelemetry,
  isTelemetryEnabled,
  getTelemetry,
  flush,
  optOutOfTelemetry,
  type TelemetryClient,
} from '@spotify-confidence/core';

import { isDryRun } from './dry-run.js';

/** The shell convention for a command the user stopped (128 + SIGINT). */
const CANCELLED_EXIT_CODE = 130;

let running: { step: string; startedAt: number; client: TelemetryClient } | undefined;

export function telemetryMiddleware(argv: {
  telemetry: boolean;
  _: (string | number)[];
  'dry-run'?: boolean;
}): void {
  if (argv.telemetry === false) optOutOfTelemetry();
  if (isDryRun(argv)) return;
  // Turning telemetry off must not itself be tracked.
  if (argv._[0] === 'telemetry') return;
  if (!isTelemetryEnabled()) return;
  initTelemetry({ source: 'cli' });

  const step = argv._.join('.') || 'unknown';
  // The wizard replaces the global client, so the result must go through this one.
  const client = getTelemetry();
  client.track({ step, action: 'invoked' });
  running = { step, startedAt: performance.now(), client };
}

/** The error's class name, never its message, which can hold tokens or customer data. */
function errorCategory(error: unknown): string {
  if (error instanceof Error) return error.constructor.name;
  return error === undefined ? `exit-code-${String(process.exitCode)}` : 'unknown';
}

function trackResult(failure: { error: unknown } | undefined): void {
  if (!running) return;
  const { step, startedAt, client } = running;
  const durationS = (performance.now() - startedAt) / 1000;
  const exitCode = Number(process.exitCode ?? 0);
  if (failure === undefined && exitCode === CANCELLED_EXIT_CODE) {
    client.track({ step, action: 'aborted', completion: 'done', durationS });
    return;
  }
  const failed = failure !== undefined || exitCode !== 0;
  client.track({
    step,
    action: failed ? 'failed' : 'completed',
    sentiment: failed ? 'frustrated' : 'positive',
    completion: 'done',
    durationS,
    ...(failed ? { error: errorCategory(failure?.error) } : {}),
  });
}

/**
 * Runs a CLI command, then sends whether it completed (it failed if it threw or set a non-zero
 * exit code) and how long it took, and waits for telemetry to be sent.
 */
export async function runTracked<T>(run: () => Promise<T>): Promise<T> {
  running = undefined;
  let failure: { error: unknown } | undefined;
  try {
    return await run();
  } catch (error) {
    failure = { error };
    throw error;
  } finally {
    trackResult(failure);
    running = undefined;
    await flush();
  }
}
