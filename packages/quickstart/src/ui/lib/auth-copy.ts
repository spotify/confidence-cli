import type { AuthMode } from '@spotify-confidence/shared-kernel';

export type AuthCopy = {
  title: string;
  intro: string;
  spinner: string;
  waiting: string;
  /** Shown once the browser step finishes; `workspace` is the account logged in to, if any. */
  done: (workspace: string | null) => string;
  stepLabel: string;
  telemetryPrefix: string;
};

function authenticatedAs(workspace: string | null): string {
  return `Authenticated${workspace ? ` as ${workspace}` : ''}`;
}

export const AUTH_COPY: Record<AuthMode, AuthCopy> = {
  login: {
    title: 'Log in to Confidence',
    intro: 'Log in so the wizard can create flags and set up your project.',
    spinner: 'Waiting for browser login...',
    waiting: 'Open this link on any device and verify the code before approving:',
    done: authenticatedAs,
    stepLabel: 'Log in to Confidence',
    telemetryPrefix: 'authenticate',
  },
  signup: {
    title: 'Create your Confidence account',
    intro: 'Create an account so the wizard can create flags and set up your project.',
    spinner: 'Waiting for browser sign-up...',
    waiting: 'Open in a signed-out browser and choose "Create a new workspace":',
    done: authenticatedAs,
    stepLabel: 'Create Confidence account',
    telemetryPrefix: 'authenticate.signup',
  },
};
