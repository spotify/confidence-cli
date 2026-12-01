import { getIntegration } from '@spotify-confidence/core';
import { useSession } from '../../store.js';

/** The IDE to continue in, or null when none was chosen or its CLI isn't installed. */
export function useIdeIdName() {
  const { ide } = useSession();
  if (!ide) return null;
  const integration = getIntegration(ide);
  return integration.isCliInstalled() ? integration.name : null;
}
