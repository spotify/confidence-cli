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

/** Settles like `step`, except never once `unmounted` aborts, so callers never act on a screen that's gone. */
export function whileMounted<T>(unmounted: AbortSignal, step: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    step.then(
      (value) => unmounted.aborted || resolve(value),
      (err: unknown) => unmounted.aborted || reject(err),
    );
  });
}
