import { beforeEach, afterEach } from 'bun:test';
import type { ReactElement } from 'react';
import { render } from 'ink-testing-library';
import { stubPathCommands } from '@spotify-confidence/testing/scaffold';
import { store, type StoreOptions } from '#ui/store.js';
import { WizardRouter } from '#ui/router.js';
import { SCREEN_TRANSITIONS } from '#ui/lib/screen-transitions.js';
import { RouterContext } from '#ui/hooks/useRouter.js';
import { App } from '#ui/App.js';
import type { IdeId, OnboardingGoal } from '@spotify-confidence/shared-kernel';
import type { AuthState } from '@spotify-confidence/shared-kernel';
import type { SignupIdentity } from '@spotify-confidence/core';
import type { ScreenId } from '#ui/lib/session.js';

// Screens may discover or launch agents on mount. Tests opt in to individual stubs.
let path: Disposable;
beforeEach(() => {
  path = stubPathCommands();
});
afterEach(() => path[Symbol.dispose]());

// ink-testing-library's Stdout provides columns (100) but not rows,
// so useTerminalSize defaults to 24 — below SHORT_THRESHOLD (28).
// Patch the Stdout prototype once so all renders get a realistic height.
const probe = render(<></>);
const stdoutProto = Object.getPrototypeOf((probe as Record<string, unknown>).stdout);
Object.defineProperty(stdoutProto, 'rows', { get: () => 40, configurable: true });
probe.unmount();

type RenderOptions = StoreOptions & {
  screen?: ScreenId;
  authState?: AuthState;
  signup?: SignupIdentity;

  ide?: IdeId;
  plugins?: IdeId[];

  framework?: string;

  goals?: OnboardingGoal[];
};

export function renderScreen(element: ReactElement, opts?: RenderOptions) {
  setupStore(opts);

  const router = new WizardRouter(SCREEN_TRANSITIONS);
  const result = render(<RouterContext.Provider value={router}>{element}</RouterContext.Provider>);

  return {
    ...result,
    cleanup: result.unmount,
    [Symbol.dispose]: result.unmount,
  };
}

export function renderApp(opts?: RenderOptions) {
  setupStore(opts);

  const result = render(<App />);

  return {
    ...result,
    cleanup: result.unmount,
    [Symbol.dispose]: result.unmount,
  };
}

function setupStore(opts: RenderOptions = {}): void {
  store.init(opts);

  if (opts.screen) store.navigateTo(opts.screen);
  if (opts.ide) store.setIde(opts.ide);
  if (opts.plugins) store.setPluginTargets(opts.plugins);
  if (opts.framework) store.setFramework(opts.framework);
  if (opts.authState) store.setAuthState(opts.authState);
  if (opts.signup) store.setSignup(opts.signup);
  if (opts.goals) store.setOnboardingGoals(opts.goals);
}
