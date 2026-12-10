const isOne = (value: string | undefined) => value === '1';
const UNSET = new Set(['', '0', 'false', 'no', 'off']);
const isSet = (value: string | undefined) =>
  value !== undefined && !UNSET.has(value.trim().toLowerCase());

const AGENTS = [
  { name: 'claude-code', key: 'CLAUDECODE', matches: isOne },
  { name: 'cursor-or-grok', key: 'CURSOR_AGENT', matches: isOne },
  { name: 'gemini-cli', key: 'GEMINI_CLI', matches: isOne },
  { name: 'codex', key: 'CODEX_SANDBOX', matches: isSet },
  { name: 'codex', key: 'CODEX_SANDBOX_NETWORK_DISABLED', matches: isOne },
] as const;

/**
 * The AI coding agent running this process, if it announces itself through its environment.
 * Cursor and Grok Build both set `CURSOR_AGENT`; Codex is only seen when it runs sandboxed.
 */
export function detectAgent(): string | undefined {
  return AGENTS.find(({ key, matches }) => matches(process.env[key]))?.name;
}
