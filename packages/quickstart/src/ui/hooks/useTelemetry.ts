import { useEffect, useRef } from 'react';
import { $session } from '../store.js';
import { getTelemetry, type TelemetryCompletion } from '@spotify-confidence/core';
import { screenEntered } from '../lib/telemetry-events.js';
import type { ScreenId } from '../lib/session.js';

export function useTelemetry(completionFor: (screen: ScreenId) => TelemetryCompletion): void {
  const prevScreenRef = useRef($session.get().currentScreen);
  const prevRegionRef = useRef($session.get().authState.region);

  useEffect(
    function trackInitialScreenAndSubscribe() {
      const telemetry = getTelemetry();
      const initial = $session.get();

      telemetry.track(screenEntered(initial.currentScreen, completionFor(initial.currentScreen)));

      const unsubscribe = $session.listen(function onSessionChange(session) {
        if (session.currentScreen !== prevScreenRef.current) {
          prevScreenRef.current = session.currentScreen;
          telemetry.track(
            screenEntered(session.currentScreen, completionFor(session.currentScreen)),
          );
        }

        const newRegion = session.authState.region;
        if (newRegion && newRegion !== prevRegionRef.current) {
          prevRegionRef.current = newRegion;
          telemetry.updateRegion(newRegion);
        }
      });

      return unsubscribe;
    },
    [completionFor],
  );
}
