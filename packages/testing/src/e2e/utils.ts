import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ONBOARDING_INVOCATION_FILE } from './mocks/index.js';

/**
 * The recorded invocation of an IDE CLI during onboarding,
 * written to disk by the mock binary so tests can assert on the
 * exact command, arguments, and prompt that were passed.
 */
export type Invocation = {
  /** The IDE binary name (e.g. `'claude'`, `'cursor'`, `'codex'`). */
  command: string;
  /** The full argument list passed to the binary. */
  args: string[];
  /** The onboarding prompt sent to the IDE. */
  prompt: string;
};

/**
 * Reads the onboarding invocation JSON that the mock IDE binary wrote
 * to the project directory during onboarding.
 *
 * @param cwd - The project directory (typically `session.cwd`).
 * @returns The parsed {@link Invocation} containing the command, args, and prompt.
 *
 * @example
 * ```ts
 * const invocation = readInvocation(session.cwd);
 * expect(invocation.command).toBe('claude');
 * expect(invocation.prompt).toContain('Confidence SDK');
 * ```
 */
export function readInvocation(cwd: string): Invocation {
  return JSON.parse(readFileSync(join(cwd, ONBOARDING_INVOCATION_FILE), 'utf-8')) as Invocation;
}
