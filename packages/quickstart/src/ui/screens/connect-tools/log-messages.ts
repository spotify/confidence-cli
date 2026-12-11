import type { LogMessage } from '../../lib/log-messages.js';

export function toolsConnected(
  phase: 'already-connected' | 'connected' | 'skipped',
  connected: string[],
): LogMessage {
  return {
    input:
      phase === 'skipped'
        ? 'Skip'
        : phase === 'already-connected'
          ? '(auto — already connected)'
          : 'Connect',
    output: connected.length > 0 ? connected.join(', ') : 'Skipped',
  };
}

export function mcpDetected(name: string, status: string): LogMessage {
  return { input: `Detect ${name}`, output: status };
}

export function mcpRegistered(opts: { name: string; url: string; ide: string }): LogMessage {
  return { input: `Register ${opts.name} → ${opts.url} [${opts.ide}]`, output: 'Registered' };
}
