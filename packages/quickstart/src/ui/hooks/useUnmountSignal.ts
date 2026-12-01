import { useEffect, useState } from 'react';

/** A signal that aborts when the calling component unmounts. */
export function useUnmountSignal(): AbortSignal {
  const [controller] = useState(() => new AbortController());
  useEffect(
    function abortOnUnmount() {
      return () => controller.abort();
    },
    [controller],
  );
  return controller.signal;
}
