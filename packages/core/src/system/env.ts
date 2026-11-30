import { ENV_VARS } from '@spotify-confidence/shared-kernel';

type EnvKey = 'NODE_ENV' | 'CI' | 'DEBUG' | (typeof ENV_VARS)[keyof typeof ENV_VARS];

export function env(key: EnvKey): string | undefined;
export function env(key: EnvKey, defaultValue: string): string;
export function env(key: EnvKey, defaultValue?: string): string | undefined {
  return process.env[key] ?? defaultValue;
}

export function isCI(): boolean {
  return env('CI') === 'true';
}

export function isDebug(): boolean {
  return env('DEBUG') === 'true';
}

export function isInteractive(): boolean {
  return Boolean(process.stdin.isTTY) && Boolean(process.stdout.isTTY) && !isCI();
}
