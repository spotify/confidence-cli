import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { isOnPath } from '../../exec/resolve-bin.js';
import { GROK_CLI, GROK_INSTALL_HINT } from './cli.js';

// Grok has no command that reports login state, and headless runs fail when logged out.
// `grok login` writes ~/.grok/auth.json; an XAI_API_KEY works instead of a login.
function isLoggedIn(): boolean {
  return Boolean(process.env.XAI_API_KEY) || existsSync(join(homedir(), '.grok', 'auth.json'));
}

export function prepare(): Promise<void> {
  if (!isOnPath(GROK_CLI)) {
    return Promise.reject(
      new Error(`Grok Build CLI not found. Install it with: ${GROK_INSTALL_HINT}`),
    );
  }
  if (!isLoggedIn()) {
    return Promise.reject(new Error("You're not logged in to Grok Build. Run `grok login` first."));
  }
  return Promise.resolve();
}
