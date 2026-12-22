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

/**
 * Settles like `step`, except never once `unwanted` aborts (the screen unmounted, say), so callers
 * never act on a result nobody is waiting for.
 */
export function whileMounted<T>(unwanted: AbortSignal, step: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    step.then(
      (value) => unwanted.aborted || resolve(value),
      (err: unknown) => unwanted.aborted || reject(err),
    );
  });
}
