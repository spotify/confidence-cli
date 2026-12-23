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

/** Settles like `step`, but never once the screen has unmounted, so nobody acts on a late result. */
export async function whileMounted<T>(unmounted: AbortSignal, step: Promise<T>): Promise<T> {
  try {
    return await step;
  } finally {
    if (unmounted.aborted) await new Promise(() => {});
  }
}
