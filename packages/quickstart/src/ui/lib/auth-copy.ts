import type { AuthMode } from '@spotify-confidence/shared-kernel';

export type AuthCopy = {
  title: string;
  intro: string;
  spinner: string;
  waiting: string;
  /** Shown when this step succeeds without a workspace yet. */
  signedUp?: string;
  stepLabel: string;
  telemetryPrefix: string;
};

export function authenticatedAs(workspace: string | null): string {
  return `Authenticated${workspace ? ` as ${workspace}` : ''}`;
}

export const AUTH_COPY: Record<AuthMode, AuthCopy> = {
  login: {
    title: 'Log in to Confidence',
    intro: 'Log in so the wizard can create flags and set up your project.',
    spinner: 'Waiting for browser login...',
    waiting: 'Open this link on any device and verify the code before approving:',
    stepLabel: 'Log in to Confidence',
    telemetryPrefix: 'authenticate',
  },
  signup: {
    title: 'Create your Confidence account',
    intro: 'Create your login, then the wizard sets up your workspace.',
    spinner: 'Waiting for browser sign-up...',
    waiting: 'Open this link on any device, create your login and check the code before approving:',
    signedUp: 'Signed up. Next, set up your workspace.',
    stepLabel: 'Create Confidence account',
    telemetryPrefix: 'authenticate.signup',
  },
};
