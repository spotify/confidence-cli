import { homedir } from 'node:os';
import { join } from 'node:path';

export const GROK_CLI = 'grok';
export const GROK_INSTALL_HINT = 'curl -fsSL https://x.ai/cli/install.sh | bash';

/** Grok's config directory; `GROK_HOME` moves it. */
export function grokHome(): string {
  return process.env.GROK_HOME || join(homedir(), '.grok');
}

export function userConfigPath(): string {
  return join(grokHome(), 'config.toml');
}
