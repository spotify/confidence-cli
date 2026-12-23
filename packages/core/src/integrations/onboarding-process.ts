import { spawn } from '../exec/exec.js';
import { ONBOARDING_TIMEOUT_MS } from './constants.js';
import type { OnboardingCallbacks, OnboardingOpts, OnboardingRun } from './types.js';
import { ProcessExitError, spawnErrorMessage } from './errors.js';
import { isStatusLine, normalizeStatusLine } from './utils.js';

type OnboardingProcessOpts = {
  bin: string;
  args: string[] | (() => string[]);
  /** Write the prompt to stdin instead of passing it in `args`. */
  promptOnStdin?: boolean;
  /** Extracts the agent's text lines from one line of the process's stdout. */
  parseLine: (line: string) => string[];
};

async function* lines(stream: ReadableStream<string>): AsyncGenerator<string> {
  let buffer = '';
  for await (const chunk of stream) {
    buffer += chunk;
    let newline: number;
    while ((newline = buffer.indexOf('\n')) !== -1) {
      yield buffer.slice(0, newline);
      buffer = buffer.slice(newline + 1);
    }
  }
  if (buffer) yield buffer;
}

export function runOnboardingProcess(
  command: OnboardingProcessOpts,
  opts: OnboardingOpts,
  callbacks: OnboardingCallbacks,
): OnboardingRun | null {
  const { bin, args, promptOnStdin = false, parseLine } = command;

  let proc: ReturnType<typeof spawn>;
  try {
    proc = spawn(bin, typeof args === 'function' ? args() : args, {
      cwd: opts.projectDir,
      timeout: ONBOARDING_TIMEOUT_MS,
      stdin: promptOnStdin ? 'pipe' : 'ignore',
    });
  } catch (err) {
    callbacks.onError(spawnErrorMessage(bin, err as NodeJS.ErrnoException), err as Error);
    return null;
  }

  const controller = new AbortController();
  const { signal } = controller;
  let finished = false;
  function kill() {
    if (finished || signal.aborted) return;
    proc.kill();
    controller.abort();
  }

  async function writePrompt() {
    if (!promptOnStdin || !proc.stdin || typeof proc.stdin === 'number') return;
    await proc.stdin.write(opts.prompt);
    await proc.stdin.end();
  }

  const allLines: string[] = [];
  let stderrBuf = '';

  async function readStdout() {
    const stdout = (proc.stdout as ReadableStream).pipeThrough(new TextDecoderStream(), { signal });
    for await (const raw of lines(stdout)) {
      const trimmed = raw.trim();
      if (!trimmed) continue;

      for (const text of parseLine(trimmed)) {
        if (signal.aborted) return;
        const line = text.trim();
        if (!line) continue;

        allLines.push(line);
        callbacks.onStdout(line);

        if (!signal.aborted && isStatusLine(line)) {
          callbacks.onStatus(normalizeStatusLine(line));
        }
      }
    }
  }

  async function readStderr() {
    const stderr = (proc.stderr as ReadableStream).pipeThrough(new TextDecoderStream(), { signal });
    for await (const chunk of stderr) {
      if (signal.aborted) return;
      stderrBuf += chunk;
      const trimmed = chunk.trim();
      if (trimmed) callbacks.onStderr(trimmed);
    }
  }

  void Promise.all([proc.exited, writePrompt(), readStdout(), readStderr()]).then(
    function finish([code]) {
      if (signal.aborted) return;
      finished = true;
      if (code !== 0) {
        const error = new ProcessExitError(bin, code, stderrBuf);
        callbacks.onError(error.message, error);
        return;
      }
      callbacks.onComplete(allLines);
    },
    function fail(err: unknown) {
      if (signal.aborted) return;
      kill();
      const error = err instanceof Error ? err : new Error(String(err));
      callbacks.onError(error.message, error);
    },
  );

  return { kill };
}
