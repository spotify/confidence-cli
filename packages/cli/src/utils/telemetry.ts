import { initTelemetry, isTelemetryEnabled, getTelemetry, flush } from '@spotify-confidence/core';

import { isDryRun } from './dry-run.js';

export { flush as flushTelemetry };

/** The command being tracked, so its result can be sent when it ends. */
let running: { step: string; startedAt: number } | undefined;

export function telemetryMiddleware(argv: {
  telemetry: boolean;
  _: (string | number)[];
  'dry-run'?: boolean;
}): void {
  running = undefined;
  if (isDryRun(argv)) return;
  // `telemetry disable` must not send an event on its way to turning telemetry off.
  if (argv._[0] === 'telemetry') return;
  if (!isTelemetryEnabled() || argv.telemetry === false) return;
  initTelemetry({ source: 'cli' });

  const step = argv._.join('.') || 'unknown';
  getTelemetry().track({ step, action: 'invoked' });
  running = { step, startedAt: performance.now() };
}

/** A failure's category: the error's class name, never its message. */
function errorCategory(error: unknown): string {
  if (error instanceof Error) return error.constructor.name;
  return error === undefined ? `exit-code-${String(process.exitCode)}` : 'unknown';
}

/**
 * Sends whether the tracked command succeeded and how long it took. A command fails when it
 * throws or sets a non-zero exit code. Call once, after the command has finished.
 */
export function trackCommandResult(failure?: { error: unknown }): void {
  if (!running) return;
  const { step, startedAt } = running;
  running = undefined;

  const failed = failure !== undefined || Number(process.exitCode ?? 0) !== 0;
  getTelemetry().track({
    step,
    action: failed ? 'failed' : 'completed',
    sentiment: failed ? 'frustrated' : 'positive',
    completion: 'done',
    durationS: (performance.now() - startedAt) / 1000,
    ...(failed ? { error: errorCategory(failure?.error) } : {}),
  });
}
