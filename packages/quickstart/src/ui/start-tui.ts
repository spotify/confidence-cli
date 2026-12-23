import React from 'react';
import { render } from 'ink';
import { store, $session, type StoreOptions } from './store.js';
import { App } from './App.js';
import { initTelemetry, optOutOfTelemetry, profileDir } from '@spotify-confidence/core';

export type TuiOptions = StoreOptions & {
  telemetry?: boolean;
};

export async function startTui(opts?: TuiOptions) {
  profileDir(opts?.profile); // Throws on an invalid name, before the TUI takes over the screen.
  store.init(opts);
  if (opts?.telemetry === false) optOutOfTelemetry();
  initTelemetry({ source: 'wizard', sessionId: $session.get().sessionId });

  const debug = $session.get().debug;

  const instance = render(React.createElement(App), {
    exitOnCtrlC: true,
    alternateScreen: !debug,
  });

  await instance.waitUntilExit();
}
