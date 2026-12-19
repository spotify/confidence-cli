import { describe, it, expect, beforeEach } from 'bun:test';
import { WizardRouter } from '#ui/router.js';
import { SCREEN_TRANSITIONS } from '#ui/lib/screen-transitions.js';
import { $session, store } from '#ui/store.js';
import { ScreenId } from '#ui/lib/session.js';

describe('WizardRouter', () => {
  beforeEach(() => {
    store.init();
  });

  it('follows the transition for the current screen', () => {
    const sut = new WizardRouter(SCREEN_TRANSITIONS);

    sut.to(ScreenId.Welcome, 'start');

    expect($session.get().currentScreen).toBe(ScreenId.SystemCheck);
  });

  it('ignores navigation issued by a screen that is no longer current', () => {
    // Arrange
    const sut = new WizardRouter(SCREEN_TRANSITIONS);
    sut.to(ScreenId.Welcome, 'start');
    sut.to(ScreenId.SystemCheck, 'next');

    // Act
    sut.to(ScreenId.SystemCheck, 'next');

    // Assert
    expect($session.get().currentScreen).toBe(ScreenId.SelectGoal);
  });

  it('ignores back navigation issued by a screen that is no longer current', () => {
    // Arrange
    const sut = new WizardRouter(SCREEN_TRANSITIONS);
    sut.to(ScreenId.Welcome, 'start');

    // Act
    sut.back(ScreenId.Welcome);

    // Assert
    expect($session.get().currentScreen).toBe(ScreenId.SystemCheck);
  });
});
