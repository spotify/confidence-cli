import { env } from './env.js';

const AGENTS = [
  { name: 'claude-code', key: 'CLAUDECODE' },
  { name: 'cursor', key: 'CURSOR_AGENT' },
  { name: 'gemini-cli', key: 'GEMINI_CLI' },
] as const;

/** The AI coding agent running this process, if it announces itself through its environment. */
export function detectAgent(): string | undefined {
  return AGENTS.find(({ key }) => env(key) === '1')?.name;
}
