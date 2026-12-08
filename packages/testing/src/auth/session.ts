/**
 * Builds a `startAuthentication` fake from an `authenticate` mock, so tests keep mocking
 * one function: the login result comes from `authenticate`, and every paste is accepted.
 */
export function fakeAuthSession<O, R>(authenticate: (opts: O) => Promise<R>) {
  return (opts: O) => ({
    result: authenticate(opts),
    paste: () => Promise.resolve({ accepted: true as const }),
  });
}
