import { withAuth } from '@utils/auth.js';
import { withDebug } from '@utils/debug.js';

type Argv = Record<string, unknown>;
type AuthedHandler = (argv: Argv, token: string) => Promise<void>;
type PreparedHandler<P> = (argv: Argv, token: string, input: P) => Promise<void>;

/**
 * Wraps a handler with auth and debug timing. When `prepare` is given it runs first,
 * before any login, so invalid input is rejected without sending the user to a browser.
 */
export function withCrossCutting(fn: AuthedHandler): (argv: Argv) => Promise<void>;
export function withCrossCutting<P>(
  prepare: (argv: Argv) => P,
  fn: PreparedHandler<P>,
): (argv: Argv) => Promise<void>;
export function withCrossCutting<P>(
  first: AuthedHandler | ((argv: Argv) => P),
  second?: PreparedHandler<P>,
): (argv: Argv) => Promise<void> {
  if (!second) return withAuth(withDebug(first as AuthedHandler));

  const prepare = first as (argv: Argv) => P;
  const run = withDebug(second);
  return async (argv) => {
    const input = prepare(argv);
    await withAuth((a, token) => run(a, token, input))(argv);
  };
}
