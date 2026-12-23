import type { Argv } from 'yargs';
import { noop } from '@spotify-confidence/shared-kernel';
import {
  saveTelemetryPreference,
  telemetryStatus,
  type TelemetryReason,
} from '@spotify-confidence/core';
import { print, message, extractFlags } from '@output/index.js';
import { dryRunGuard } from '@utils/index.js';

const REASONS: Record<TelemetryReason, string> = {
  'do-not-track': 'DO_NOT_TRACK is set',
  flag: '--no-telemetry was passed',
  environment: 'CONFIDENCE_TELEMETRY is set',
  'saved-setting': 'saved with confidence telemetry enable|disable',
  ci: 'running in CI',
  development: 'running in development or tests',
  default: 'default',
};

export const telemetryCommand = {
  command: 'telemetry <action>',
  describe: 'Show or change anonymous usage telemetry',
  builder(yargs: Argv) {
    return yargs
      .command('status', 'Show whether telemetry is on, and why', noop, statusCmd)
      .command('enable', 'Turn telemetry on for every run', noop, (argv) => saveCmd(argv, true))
      .command('disable', 'Turn telemetry off for every run', noop, (argv) => saveCmd(argv, false))
      .demandCommand(1, 'Available actions: status, enable, disable')
      .strict();
  },
  handler: noop,
};

function statusCmd(argv: Record<string, unknown>): void {
  const { enabled, reason } = telemetryStatus();
  print({
    data: { enabled, reason: REASONS[reason] },
    json: { enabled, reason },
    flags: extractFlags(argv),
  });
}

function saveCmd(argv: Record<string, unknown>, enabled: boolean): void {
  if (dryRunGuard(argv, { action: enabled ? 'enable' : 'disable' })) return;

  saveTelemetryPreference(enabled);
  message(`Telemetry ${enabled ? 'enabled' : 'disabled'} for every run.`);

  const status = telemetryStatus();
  if (status.enabled !== enabled) {
    message(`It is still ${status.enabled ? 'on' : 'off'} here: ${REASONS[status.reason]}.`);
  }
}
