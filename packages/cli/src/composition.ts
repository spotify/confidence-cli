import { withAuth } from '@utils/auth.js';
import { withDebug } from '@utils/debug.js';

type AuthedHandler = (argv: Record<string, unknown>, token: string) => Promise<void>;

export function withCrossCutting(fn: AuthedHandler) {
  return withAuth(withDebug(fn));
}
