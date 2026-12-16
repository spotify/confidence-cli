/** Runs `fn` with a signal that Ctrl+C aborts, so cancelling can clean up instead of killing the process. */
export async function withInterrupt<T>(fn: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const interrupt = new AbortController();
  const onSigint = () => interrupt.abort();
  process.once('SIGINT', onSigint);
  try {
    return await fn(interrupt.signal);
  } finally {
    process.off('SIGINT', onSigint);
  }
}
