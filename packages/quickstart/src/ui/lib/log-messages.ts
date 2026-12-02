export type LogMessage = { input: string; output: string };

export function skipped(): LogMessage {
  return { input: 'Skip', output: 'Skipped' };
}

export function failed(action: string, err: unknown): LogMessage {
  return { input: action, output: `Failed: ${err instanceof Error ? err.message : String(err)}` };
}
