import type { AuthMode } from '@spotify-confidence/shared-kernel';
import { authenticatedAs } from '../../lib/auth-copy.js';
import type { LogMessage } from '../../lib/log-messages.js';

export function authCompleted(
  workspace: string | null | undefined,
  region: string | null | undefined,
  mode?: AuthMode,
): LogMessage {
  if (mode === 'signup') return { input: 'Browser sign-up', output: 'Signed up' };
  return {
    input: mode ? 'Browser login' : 'Use existing account',
    output: `${authenticatedAs(workspace ?? null)}${region ? ` (${region})` : ''}`,
  };
}
