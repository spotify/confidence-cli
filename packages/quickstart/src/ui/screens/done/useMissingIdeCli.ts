import { getIntegration } from '@spotify-confidence/core';
import { useSession } from '../../store.js';

/** The chosen IDE when its CLI isn't installed, so the screen can say how to get it. */
export function useMissingIdeCli() {
  const { ide } = useSession();
  if (!ide) return null;
  const integration = getIntegration(ide);
  return integration.isCliInstalled() ? null : integration;
}
