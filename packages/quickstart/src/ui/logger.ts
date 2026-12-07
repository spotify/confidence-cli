import type { LogMessage } from './lib/log-messages.js';
import { $session, store } from './store.js';
import type { ScreenId } from './lib/session.js';

export function log(screen: ScreenId, message: LogMessage): void {
  if (!$session.get().debug) return;
  store.addDebugEntry({ screen, ...message });
}
