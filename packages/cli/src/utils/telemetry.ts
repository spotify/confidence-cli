import { initTelemetry, isTelemetryEnabled, getTelemetry, flush } from '@spotify-confidence/core';

import { isDryRun } from './dry-run.js';

export { flush as flushTelemetry };

export function telemetryMiddleware(argv: {
  telemetry: boolean;
  _: (string | number)[];
  'dry-run'?: boolean;
}): void {
  if (isDryRun(argv)) return;
  if (!isTelemetryEnabled() || argv.telemetry === false) return;
  initTelemetry({ source: 'cli' });

  const command = argv._.join('.') || 'unknown';
  getTelemetry().track({ step: command, action: 'invoked' });
}
