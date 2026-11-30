import { formatOnboardingError } from './utils.js';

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
