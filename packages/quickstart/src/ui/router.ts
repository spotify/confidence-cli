import { $session, store } from './store.js';
import { ScreenId } from './lib/session.js';

export type TransitionMap = Record<ScreenId, Record<string, ScreenId>>;

/**
 * Every navigation names the screen it was issued from. A call from a screen
 * that is no longer current (a late timer or promise) is ignored.
 */
export class WizardRouter {
  private transitions: TransitionMap;
  private history: ScreenId[] = [];

  constructor(transitions: TransitionMap) {
    this.transitions = transitions;
  }

  to(from: ScreenId, event: string): void {
    if (!this.isCurrent(from)) return;
    const target = this.transitions[from]?.[event];
    if (!target) return;

    store.completeScreen(from);
    this.history.push(from);
    store.navigateTo(target);
  }

  back(from: ScreenId): void {
    if (!this.isCurrent(from)) return;
    const prev = this.history.pop() ?? ScreenId.Welcome;
    store.navigateTo(prev);
  }

  private isCurrent(screen: ScreenId): boolean {
    return $session.get().currentScreen === screen;
  }
}
