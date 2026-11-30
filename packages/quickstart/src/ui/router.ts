import { ScreenId } from '@spotify-confidence/core';
import { $session, store } from './store.js';

export type TransitionMap = Record<ScreenId, Record<string, ScreenId>>;

export class WizardRouter {
  private transitions: TransitionMap;
  private history: ScreenId[] = [];

  constructor(transitions: TransitionMap) {
    this.transitions = transitions;
  }

  to(event: string): void {
    const current = $session.get().currentScreen;
    const target = this.transitions[current]?.[event];
    if (!target) return;

    store.completeScreen(current);
    this.history.push(current);
    store.navigateTo(target);
  }

  back(): void {
    const prev = this.history.pop() ?? ScreenId.Welcome;
    store.navigateTo(prev);
  }
}
