import { execFile as cpExecFile, type ExecFileOptions } from 'node:child_process';
import type { ChildProcess, SpawnOptions } from 'node:child_process';
import { promisify } from 'node:util';

import crossSpawn from 'cross-spawn';

import { pathFromEnv, resolveBin } from './resolve-bin.js';

const promisifiedExecFile = promisify(cpExecFile);

/**
 * `spawn` and `execFile` that resolve Windows `.js` PATH shims.
 *
 * Why `cross-spawn` and not `Bun.spawn`: on Windows, npm installs `claude`, `cursor` and
 * `codex` as `.cmd` shims, and `Bun.spawn` refuses to pass any argument containing
 * `" % & | < > ^` to a `.cmd`/`.bat` file (BatBadBut, CVE-2024-24576; see
 * `batch_arg_has_cmd_metachars` in oven-sh/bun src/which/lib.rs, v1.4.5). Chat launches pass
 * the whole onboarding prompt as an argument, which has those characters; `cross-spawn`
 * escapes them for `cmd.exe` instead.
 *
 * @see {@link resolveBin}
 */
export function spawn(
  command: string,
  args: readonly string[],
  options?: SpawnOptions,
): ChildProcess {
  const resolved = resolveBin(command, args, { pathEnv: pathFromEnv(options?.env) });
  return crossSpawn(resolved.command, resolved.args, withEnv(options ?? {}, resolved.env));
}

export async function execFile(
  command: string,
  args: readonly string[],
  options?: ExecFileOptions,
): Promise<{ stdout: string; stderr: string }> {
  const resolved = resolveBin(command, args, { pathEnv: pathFromEnv(options?.env) });
  const { stdout, stderr } = await promisifiedExecFile(resolved.command, resolved.args, {
    ...withEnv(options ?? {}, resolved.env),
    encoding: 'utf8',
  });
  return { stdout, stderr };
}

function withEnv<T extends { env?: NodeJS.ProcessEnv }>(
  options: T,
  extra?: Record<string, string>,
): T {
  return extra ? { ...options, env: { ...(options.env ?? process.env), ...extra } } : options;
}
