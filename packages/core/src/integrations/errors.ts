export function isBinaryMissing(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException).code;
  return code === 'ENOENT' || code === 'ENOEXEC';
}

export function spawnErrorMessage(bin: string, err: NodeJS.ErrnoException): string {
  if (isBinaryMissing(err)) {
    return `${bin} CLI not found or not executable. Make sure it is installed and on your PATH.`;
  }
  return err.message;
}

const STDERR_MAX_LINES = 5;

export function formatOnboardingError(bin: string, stderr: string, code: number | null): string {
  const codeHint = code != null ? ` (code ${code})` : '';
  const headline =
    `${bin} exited with an error${codeHint}. ` +
    `This may be caused by your ${bin} setup (for example, MCP server auth or stale cache). ` +
    `Check your configuration and try again.`;

  const trimmed = stderr.trim();
  if (!trimmed) return headline;

  const lines = trimmed.split('\n');
  const detail = lines.slice(0, STDERR_MAX_LINES).join('\n');
  const overflow =
    lines.length > STDERR_MAX_LINES ? `\n... (${lines.length - STDERR_MAX_LINES} more lines)` : '';

  return `${headline}\n\n${detail}${overflow}`;
}

export class ProcessExitError extends Error {
  readonly bin: string;
  readonly code: number | null;
  readonly stderr: string;

  constructor(bin: string, code: number | null, stderr: string) {
    super(formatOnboardingError(bin, stderr, code));
    this.name = 'ProcessExitError';
    this.bin = bin;
    this.code = code;
    this.stderr = stderr;
  }
}
