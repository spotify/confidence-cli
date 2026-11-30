import type { ReactNode } from 'react';
import { type TelemetryCompletion } from '@spotify-confidence/core';
import { WelcomeScreen } from './screens/welcome/index.js';
import { AboutScreen } from './screens/about/index.js';
import { SelectFrameworkScreen } from './screens/select-framework/index.js';
import { SystemCheckScreen } from './screens/system-check/index.js';
import { InstallPluginsScreen } from './screens/install-plugins/index.js';
import { AuthenticateScreen } from './screens/authenticate/index.js';
import { ConnectToolsScreen } from './screens/connect-tools/index.js';
import { SelectGoalScreen } from './screens/select-goal/index.js';
import { OnboardProjectScreen } from './screens/onboard-project/index.js';
import { DoneScreen } from './screens/done/index.js';
import { ScreenId } from './lib/session.js';

export type ScreenEntry = {
  element: ReactNode;
  /** Shown in the debug log. */
  label: string;
  /** Funnel stage reported when the screen is entered. */
  completion: TelemetryCompletion;
};

export type ScreenRegistry = Record<ScreenId, ScreenEntry>;

export function createScreens(): ScreenRegistry {
  return {
    [ScreenId.Welcome]: { element: <WelcomeScreen />, label: 'Welcome', completion: 'starting' },
    [ScreenId.About]: { element: <AboutScreen />, label: 'About', completion: 'in_progress' },
    [ScreenId.SelectFramework]: {
      element: <SelectFrameworkScreen />,
      label: 'Select Framework',
      completion: 'in_progress',
    },
    [ScreenId.SystemCheck]: {
      element: <SystemCheckScreen />,
      label: 'Check System',
      completion: 'in_progress',
    },
    [ScreenId.InstallPlugins]: {
      element: <InstallPluginsScreen />,
      label: 'Install Plugins',
      completion: 'in_progress',
    },
    [ScreenId.Authenticate]: {
      element: <AuthenticateScreen />,
      label: 'Sign In',
      completion: 'in_progress',
    },
    [ScreenId.ConnectTools]: {
      element: <ConnectToolsScreen />,
      label: 'Connect Tools',
      completion: 'in_progress',
    },
    [ScreenId.SelectGoal]: {
      element: <SelectGoalScreen />,
      label: 'Select Goal',
      completion: 'in_progress',
    },
    [ScreenId.OnboardProject]: {
      element: <OnboardProjectScreen />,
      label: 'Onboard Project',
      completion: 'completing',
    },
    [ScreenId.Done]: { element: <DoneScreen />, label: 'Done', completion: 'done' },
  };
}
