import { useMemo } from 'react';
import type { EventsFor } from '../lib/screen-transitions.js';
import { useRouter } from './useRouter.js';
import type { ScreenId } from '../lib/session.js';

export function useNavigation<S extends ScreenId>(screen: S) {
  const router = useRouter();
  return useMemo(
    () => ({
      to: (event: EventsFor<S>) => router.to(screen, event),
      back: () => router.back(screen),
    }),
    [router, screen],
  );
}
