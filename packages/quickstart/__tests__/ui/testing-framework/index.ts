export { act, renderScreen, renderApp } from './ink/index.js';
export { createFakeChild, mockNextSpawn, interceptAgentRuns } from './mocks/index.js';

export { waitFor } from '@spotify-confidence/testing/async';
export {
  buildTestJwt,
  buildExpiredJwt,
  buildAuthState,
  prepareAuthTokens,
} from '@spotify-confidence/testing/auth';
export { createProjectDir, isolateHome } from '@spotify-confidence/testing/scaffold';

import { KEY_MAP } from '@spotify-confidence/testing/terminal';

/** @see {@link KEY_MAP.ArrowDown} */
export const ARROW_DOWN = KEY_MAP.ArrowDown;
/** @see {@link KEY_MAP.Enter} */
export const ENTER = KEY_MAP.Enter;
/** @see {@link KEY_MAP.Escape} */
export const ESCAPE = KEY_MAP.Escape;
/** @see {@link KEY_MAP.Space} */
export const SPACE = KEY_MAP.Space;
