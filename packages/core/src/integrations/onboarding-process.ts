import type { ChildProcess } from 'node:child_process';
import { createInterface } from 'node:readline';
import { spawn } from '../exec/exec.js';
import { ONBOARDING_TIMEOUT_MS } from './constants.js';
import type { OnboardingCallbacks, OnboardingOpts } from './types.js';
import { ProcessExitError } from './errors.js';
import { spawnErrorMessage } from './errors.js';
import { isStatusLine, normalizeStatusLine, tokenEnv } from './utils.js';

type OnboardingProcessOpts = {
  bin: string;
  args: string[];
  /** Write the prompt to stdin instead of passing it in `args`. */
  promptOnStdin?: boolean;
  /** Extracts the agent's text lines from one line of the process's stdout. */
  parseLine: (line: string) => string[];
};

export function runOnboardingProcess(
  command: OnboardingProcessOpts,
  opts: OnboardingOpts,
  callbacks: OnboardingCallbacks,
): ChildProcess | null {
  const { bin, args, promptOnStdin = false, parseLine } = command;

  let child: ChildProcess;
  try {
    child = spawn(bin, args, {
      cwd: opts.projectDir,
      timeout: ONBOARDING_TIMEOUT_MS,
      stdio: [promptOnStdin ? 'pipe' : 'ignore', 'pipe', 'pipe'],
      env: tokenEnv(opts.token),
    });
  } catch (err) {
    callbacks.onError(spawnErrorMessage(bin, err as NodeJS.ErrnoException), err as Error);
    return null;
  }

  if (promptOnStdin) child.stdin?.end(opts.prompt);

  if (!child.stdout) return null;

  const allLines: string[] = [];
  let stderrBuf = '';

  const rl = createInterface({ input: child.stdout });
  rl.on('line', function dispatchLine(raw: string) {
    const trimmed = raw.trim();
    if (!trimmed) return;

    for (const text of parseLine(trimmed)) {
      const line = text.trim();
      if (!line) continue;

      allLines.push(line);
      callbacks.onStdout(line);

      if (isStatusLine(line)) {
        callbacks.onStatus(normalizeStatusLine(line));
      }
    }
  });

  child.stderr?.on('data', (chunk: Buffer) => {
    stderrBuf += chunk.toString();
    const trimmed = chunk.toString().trim();
    if (trimmed) callbacks.onStderr(trimmed);
  });

  child.on('close', (code: number | null) => {
    rl.close();
    if (code !== 0) {
      const error = new ProcessExitError(bin, code, stderrBuf);
      callbacks.onError(error.message, error);
      return;
    }
    callbacks.onComplete(allLines);
  });

  child.on('error', (err: NodeJS.ErrnoException) => {
    rl.close();
    callbacks.onError(spawnErrorMessage(bin, err), err);
  });

  return child;
}
