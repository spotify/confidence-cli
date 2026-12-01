import { ENV_VARS } from '@spotify-confidence/shared-kernel';
import { STATUS_PREFIX } from './constants.js';

type StatusLine = `STATUS: ${string}`;

export function isStatusLine(line: string): line is StatusLine {
  return line.startsWith(STATUS_PREFIX);
}

export function normalizeStatusLine(line: StatusLine) {
  return line.slice(STATUS_PREFIX.length);
}

const MAX_REPORT_LINE_LENGTH = 60;
const CHANGE_PREFIXES = ['Created', 'Modified', 'Added'];

// Agents repeat their final summary (once while streaming, once in the closing
// event), so the same change can arrive several times.
export function extractCodeChanges(lines: string[]): string[] {
  const changes = new Map<string, string>();

  for (const line of lines) {
    if (isStatusLine(line)) continue;

    const change = stripMarkdown(stripListMarker(line)).trim();
    if (!CHANGE_PREFIXES.some((prefix) => change.startsWith(prefix))) continue;

    const key = change.toLowerCase();
    if (!changes.has(key)) changes.set(key, truncate(change));
  }

  return [...changes.values()];
}

function truncate(text: string) {
  return text.length > MAX_REPORT_LINE_LENGTH
    ? text.slice(0, MAX_REPORT_LINE_LENGTH - 1) + '…'
    : text;
}

function stripListMarker(text: string) {
  return text.replace(/^\s*(?:[-*•✓]|\d+\.)\s+/, '');
}

function stripMarkdown(text: string) {
  return text.replace(/\*\*(.*?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1');
}

export function tokenEnv(token: string | undefined): NodeJS.ProcessEnv | undefined {
  return token ? { ...globalThis.process.env, [ENV_VARS.accessToken]: token } : undefined;
}

export function parseJson<T>(text: string): T | null {
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}
