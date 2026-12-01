import { isOnPath } from '../../exec/resolve-bin.js';
import { GROK_CLI, GROK_INSTALL_HINT } from './cli.js';

// Grok Build documents no version output format and no non-interactive login check,
// so preparing only verifies the CLI is installed; `grok` prompts for login itself.
export function prepare(): Promise<void> {
  if (!isOnPath(GROK_CLI)) {
    return Promise.reject(
      new Error(`Grok Build CLI not found. Install it with: ${GROK_INSTALL_HINT}`),
    );
  }
  return Promise.resolve();
}
