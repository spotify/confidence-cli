import { useCallback } from 'react';
import type { LogMessage } from '../lib/log-messages.js';
import { log } from '../lib/logger.js';
import type { ScreenId } from '../lib/session.js';

export function useLogger(screen: ScreenId): (message: LogMessage) => void {
  return useCallback((message: LogMessage) => log(screen, message), [screen]);
}
