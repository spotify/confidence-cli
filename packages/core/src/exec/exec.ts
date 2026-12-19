import { pathFromEnv, resolveBin } from './resolve-bin.js';

type Env = Record<string, string | undefined>;

export type ExecOptions = {
  cwd?: string;
  env?: Env;
  /** Kill the process (SIGTERM) after this many milliseconds. */
  timeout?: number;
};

type Stdio = 'pipe' | 'inherit' | 'ignore';

export type SpawnOptions = ExecOptions & {
  stdin?: Stdio;
  stdout?: Stdio;
  stderr?: Stdio;
};

/** A command that exited non-zero, with its output. `code` is the exit code, as in Node. */
export class ExecError extends Error {
  readonly code: number | null;
  readonly stdout: string;
  readonly stderr: string;

  constructor(command: string, code: number | null, stdout: string, stderr: string) {
    super(`${command} exited with code ${code}${stderr.trim() ? `: ${stderr.trim()}` : ''}`);
    this.name = 'ExecError';
    this.code = code;
    this.stdout = stdout;
    this.stderr = stderr;
  }
}

/**
 * Starts `command` with `Bun.spawn`, which finds `.exe`/`.cmd`/`.bat` on Windows by itself, and
 * resolves the e2e layout's `.js` shims ({@link resolveBin}). Throws synchronously with code
 * `ENOENT` when the command isn't installed.
 *
 * Arguments must not contain `" % & | < > ^` or newlines: on Windows, Bun refuses to pass them to
 * a `.cmd` shim, which is how npm installs `claude`, `cursor` and `codex`. Long or free-form text
 * goes through stdin or a prompt file instead (see `writePromptFile`).
 */
export function spawn(command: string, args: readonly string[], options: SpawnOptions = {}) {
  const env = options.env ?? process.env;
  const resolved = resolveBin(command, args, { pathEnv: pathFromEnv(env) });
  return Bun.spawn([resolved.command, ...resolved.args], {
    cwd: options.cwd,
    env: resolved.env ? { ...env, ...resolved.env } : env,
    timeout: options.timeout,
    stdin: options.stdin ?? 'ignore',
    stdout: options.stdout ?? 'pipe',
    stderr: options.stderr ?? 'pipe',
  });
}

const MAX_OUTPUT_BYTES = 1024 * 1024;

async function collect(
  stream: ReadableStream<Uint8Array>,
  name: string,
  signal: AbortSignal,
): Promise<string> {
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  const sink = new WritableStream<Uint8Array>({
    write(chunk) {
      size += chunk.byteLength;
      if (size > MAX_OUTPUT_BYTES) throw new Error(`${name} exceeded ${MAX_OUTPUT_BYTES} bytes`);
      text += decoder.decode(chunk, { stream: true });
    },
  });
  await stream.pipeTo(sink, { signal });
  return text + decoder.decode();
}

/** Runs `command` to completion; rejects with {@link ExecError} on a non-zero exit. */
export async function execFile(
  command: string,
  args: readonly string[],
  options: ExecOptions = {},
): Promise<{ stdout: string; stderr: string }> {
  const proc = spawn(command, args, options);
  const controller = new AbortController();
  const [stdout, stderr, code] = await Promise.all([
    collect(proc.stdout as ReadableStream<Uint8Array>, `${command} stdout`, controller.signal),
    collect(proc.stderr as ReadableStream<Uint8Array>, `${command} stderr`, controller.signal),
    proc.exited,
  ]).catch((error: unknown) => {
    proc.kill();
    controller.abort();
    throw error;
  });
  if (code !== 0) throw new ExecError(command, code, stdout, stderr);
  return { stdout, stderr };
}
