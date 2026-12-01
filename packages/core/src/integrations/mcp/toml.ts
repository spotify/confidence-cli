import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

// Minimal editing of `[mcp_servers.<name>]` tables in a TOML agent config (Codex, Grok Build).
// Only the shapes this module writes are understood; everything else is left untouched.

type TomlSection = {
  start: number;
  end: number;
  body: string;
};

const SECTION_HEADER = /^\[mcp_servers\.([^\]]+)\]/gm;

/** Encodes a TOML basic string. JSON string escapes are a subset of TOML's. */
function tomlString(value: string): string {
  return JSON.stringify(value);
}

function parseTomlString(quoted: string): string {
  return JSON.parse(quoted) as string;
}

export function listTomlSections(content: string): string[] {
  return [...content.matchAll(SECTION_HEADER)].map((m) => m[1]);
}

export function findTomlSection(content: string, serverName: string): TomlSection | null {
  const header = `[mcp_servers.${serverName}]`;
  const start = content.indexOf(header);
  if (start === -1) return null;

  const nextSection = content.indexOf('\n[', start + header.length);
  const end = nextSection === -1 ? content.length : nextSection;
  return { start, end, body: content.slice(start, end) };
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** The `<headersKey> = { ... }` line of a section, if present. */
function headersLine(body: string, headersKey: string): string | undefined {
  return body.match(new RegExp(`^${escapeRegExp(headersKey)}\\s*=.*$`, 'm'))?.[0];
}

/** Reads one entry of a section's inline headers table. */
export function readHttpHeader(opts: {
  content: string;
  serverName: string;
  headersKey: string;
  header: string;
}): string | undefined {
  const body = findTomlSection(opts.content, opts.serverName)?.body;
  const line = body && headersLine(body, opts.headersKey);
  const match = line?.match(
    new RegExp(`${escapeRegExp(tomlString(opts.header))}\\s*=\\s*("(?:[^"\\\\]|\\\\.)*")`),
  );
  return match ? parseTomlString(match[1]) : undefined;
}

export function removeTomlSection(configPath: string, serverName: string): void {
  if (!existsSync(configPath)) return;

  const content = readFileSync(configPath, 'utf-8');
  const section = findTomlSection(content, serverName);
  if (!section) return;

  const before = content.slice(0, section.start).replace(/\n+$/, '');
  const after = content.slice(section.end);
  const result = (before + after).trim();

  writeFileSync(configPath, result ? result + '\n' : '', 'utf-8');
}

export function ensureTomlSection(serverName: string, url: string, configPath: string): void {
  const content = existsSync(configPath) ? readFileSync(configPath, 'utf-8') : '';
  if (findTomlSection(content, serverName)) return;

  const section = `\n[mcp_servers.${serverName}]\nurl = ${tomlString(url)}\n`;
  mkdirSync(dirname(configPath), { recursive: true });
  writeFileSync(configPath, content.trimEnd() + section, 'utf-8');
}

export function patchHttpHeaders(opts: {
  serverName: string;
  headers: Readonly<Record<string, string>>;
  configPath: string;
  /** The section key holding the headers table: `http_headers` (Codex) or `headers` (Grok Build). */
  headersKey: string;
}): void {
  const { serverName, headers, configPath, headersKey } = opts;
  if (Object.keys(headers).length === 0) return;

  let content = readFileSync(configPath, 'utf-8');
  const section = findTomlSection(content, serverName);
  if (!section) return;

  const entries = Object.entries(headers)
    .map(([k, v]) => `${tomlString(k)} = ${tomlString(v)}`)
    .join(', ');
  const headerLine = `${headersKey} = { ${entries} }`;

  const existingLine = headersLine(section.body, headersKey);
  if (existingLine) {
    const lineStart = section.start + section.body.indexOf(existingLine);
    content =
      content.slice(0, lineStart) + headerLine + content.slice(lineStart + existingLine.length);
  } else {
    const before = content.slice(0, section.end).trimEnd();
    const after = content.slice(section.end);
    content = before + '\n' + headerLine + '\n' + after;
  }

  writeFileSync(configPath, content, 'utf-8');
}
