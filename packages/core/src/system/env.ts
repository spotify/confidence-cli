import { ENV_VARS } from '@spotify-confidence/shared-kernel';

type EnvKey = 'NODE_ENV' | 'CI' | 'DEBUG' | 'BROWSER' | (typeof ENV_VARS)[keyof typeof ENV_VARS];

export function env(key: EnvKey): string | undefined;
export function env(key: EnvKey, defaultValue: string): string;
export function env(key: EnvKey, defaultValue?: string): string | undefined {
  return process.env[key] ?? defaultValue;
}

const UNSET = new Set(['', '0', 'false', 'no', 'off']);

/** True when a flag-style variable is set to anything but empty, `0`, `false`, `no` or `off`. */
export function isSet(value: string | undefined): boolean {
  return value !== undefined && !UNSET.has(value.trim().toLowerCase());
}

export function isCI(): boolean {
  return env('CI') === 'true';
}

let debugEnabled = false;

/** Turns on debug output for this process (e.g. from a `--debug` flag). */
export function setDebug(enabled: boolean): void {
  debugEnabled = enabled;
}

/** True when enabled via `setDebug` or when the user set `DEBUG=true`. */
export function isDebug(): boolean {
  return debugEnabled || env('DEBUG') === 'true';
}

export function isInteractive(): boolean {
  return Boolean(process.stdin.isTTY) && Boolean(process.stdout.isTTY) && !isCI();
}
