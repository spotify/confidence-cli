import { mock, spyOn } from 'bun:test';

function toStreamJsonLine(text: string): string {
  const event = { type: 'assistant', message: { content: [{ type: 'text', text }] } };
  return JSON.stringify(event);
}

type FakeChildOptions = {
  lines?: string[];
  exitCode?: number;
  /** Thrown by `Bun.spawn` itself, as it does for a missing command (ENOENT). */
  error?: Error;
  stderrOutput?: string;
  hang?: boolean;
};

/** A stand-in for the `Bun.Subprocess` of an onboarding agent run. */
export function createFakeChild(opts: FakeChildOptions = {}) {
  const { lines = [], exitCode = 0, error, stderrOutput, hang = false } = opts;
  const encoder = new TextEncoder();
  let stdoutController!: ReadableStreamDefaultController<Uint8Array>;
  let stderrController!: ReadableStreamDefaultController<Uint8Array>;
  let resolveExited!: (code: number) => void;
  let closed = false;

  const stdout = new ReadableStream<Uint8Array>({ start: (c) => (stdoutController = c) });
  const stderr = new ReadableStream<Uint8Array>({ start: (c) => (stderrController = c) });
  const exited = new Promise<number>((resolve) => (resolveExited = resolve));

  function close(code: number) {
    if (closed) return;
    closed = true;
    stdoutController.close();
    stderrController.close();
    resolveExited(code);
  }

  if (stderrOutput) stderrController.enqueue(encoder.encode(stderrOutput));
  for (const line of lines) stdoutController.enqueue(encoder.encode(toStreamJsonLine(line) + '\n'));
  if (!hang) close(exitCode);

  return {
    error,
    stdout,
    stderr,
    stdin: null,
    pid: 1234,
    exited,
    kill: mock(() => close(143)),
  };
}

type FakeChild = ReturnType<typeof createFakeChild>;

const queued: FakeChild[] = [];

/** Agent runs stream JSON (claude, cursor, grok) or JSON events (`codex exec --json`). */
function isAgentRun(cmd: readonly string[]): boolean {
  return cmd.includes('stream-json') || (cmd.includes('exec') && cmd.includes('--json'));
}

/** Spies on `Bun.spawn` (the process boundary): agent runs get the queued fakes, the rest run for real. */
export function interceptAgentRuns() {
  const realSpawn = Bun.spawn;
  const spy = spyOn(Bun, 'spawn').mockImplementation(((
    input: string[] | { cmd: string[] },
    options?: Parameters<typeof Bun.spawn>[1],
  ) => {
    const cmd = Array.isArray(input) ? input : input.cmd;
    if (!isAgentRun(cmd))
      return Array.isArray(input) ? realSpawn(input, options) : realSpawn(input);
    const next = queued.shift();
    if (!next) throw new Error(`Unexpected agent launch: ${cmd[0]}`);
    if (next.error) throw next.error;
    return next;
  }) as unknown as typeof Bun.spawn);
  return () => {
    queued.length = 0;
    spy.mockRestore();
  };
}

/** The next onboarding agent run gets `child` (or a fake built from `opts`) instead of a real process. */
export function mockNextSpawn(optsOrChild?: FakeChildOptions | FakeChild): void {
  queued.push(optsOrChild && 'exited' in optsOrChild ? optsOrChild : createFakeChild(optsOrChild));
}
