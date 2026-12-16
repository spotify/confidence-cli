import { SIGNUP_URL, type AuthMode } from '@spotify-confidence/shared-kernel';

export type AuthCopy = {
  title: string;
  intro: string;
  spinner: string;
  waiting: string;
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
    title: 'Set up your Confidence workspace',
    intro: 'Create a workspace, then sign in to it.',
    spinner: 'Waiting for device approval...',
    waiting: `1. Create your workspace first:\n${SIGNUP_URL}\n\n2. Sign in below and select your workspace. Check the code before approving:`,
    stepLabel: 'Create workspace and log in',
    telemetryPrefix: 'authenticate.signup',
  },
};
