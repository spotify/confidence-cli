import {
  CONFIDENCE_SITE_URL,
  DeviceLoginError,
  type AuthResult,
  type CreatedAccount,
  type DeviceAuthorization,
} from '@spotify-confidence/core';
import { isJsonOutput, message, print, type FormatFlags } from './print.js';

export function authCommand(
  command: 'login' | 'login --finish' | 'signup',
  profile?: string,
): string {
  return `confidence ${command}${profile ? ` --profile=${shellQuote(profile)}` : ''}`;
}

function shellQuote(value: string): string {
  return /^[\w.@-]+$/.test(value) ? value : `'${value.replace(/'/g, `'\\''`)}'`;
}

export function retryLogin(err: unknown, profile?: string): string {
  return authCommand(
    err instanceof DeviceLoginError && err.nextStep === 'finish' ? 'login --finish' : 'login',
    profile,
  );
}

export function loginFailure(err: unknown, profile?: string): string {
  const text = `Login failed: ${err instanceof Error ? err.message : String(err)}`;
  return err instanceof DeviceLoginError ? `${text} Run \`${retryLogin(err, profile)}\`.` : text;
}

export function printDevicePrompt(
  auth: DeviceAuthorization,
  say: (text: string) => void,
  nextStep = 'Sign in there and confirm the code. Waiting for approval...',
): void {
  say(`Open this link on your phone or browser:\n  ${auth.verificationUriComplete}`);
  say(`Code: ${auth.userCode}`);
  say(nextStep);
}

export function printPendingLogin(
  auth: DeviceAuthorization,
  flags: FormatFlags,
  profile?: string,
): void {
  const nextCommand = authCommand('login --finish', profile);
  if (isJsonOutput(flags)) {
    const { userCode, verificationUri, verificationUriComplete, expiresIn } = auth;
    print({
      data: { userCode, verificationUri, verificationUriComplete, expiresIn, nextCommand },
      flags,
    });
  } else {
    printDevicePrompt(
      auth,
      message,
      `Sign in there and confirm the code, then run:\n  ${nextCommand}`,
    );
  }
}

export function printAuthResult(
  result: AuthResult,
  flags: FormatFlags,
  created?: CreatedAccount,
): void {
  const workspace = result.workspace ?? null;
  if (isJsonOutput(flags)) {
    const createdWorkspace = created && {
      displayName: created.displayName,
      loginId: created.loginId,
    };
    print({ data: { createdWorkspace, workspace, region: result.region }, flags });
    return;
  }
  if (created) message(`Created workspace ${created.displayName} (${created.loginId}).`);
  message(`Authenticated as ${workspace ?? 'unknown'} (${result.region})`);
  if (created) message(`Open Confidence at ${CONFIDENCE_SITE_URL}`);
}
