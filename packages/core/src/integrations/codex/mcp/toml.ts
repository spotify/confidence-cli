import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

// Minimal editing of `[mcp_servers.<name>]` tables in Codex's config.toml.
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

/** Reads one entry of a section's inline `http_headers` table. */
export function readHttpHeader(
  content: string,
  serverName: string,
  header: string,
): string | undefined {
  const body = findTomlSection(content, serverName)?.body;
  const match = body?.match(new RegExp(`${tomlString(header)}\\s*=\\s*("(?:[^"\\\\]|\\\\.)*")`));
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

export function patchHttpHeaders(
  serverName: string,
  headers: Readonly<Record<string, string>>,
  configPath: string,
): void {
  if (Object.keys(headers).length === 0) return;

  let content = readFileSync(configPath, 'utf-8');
  const section = findTomlSection(content, serverName);
  if (!section) return;

  const entries = Object.entries(headers)
    .map(([k, v]) => `${tomlString(k)} = ${tomlString(v)}`)
    .join(', ');
  const headerLine = `http_headers = { ${entries} }`;

  const existingMatch = section.body.match(/^http_headers\s*=.*$/m);
  if (existingMatch) {
    const lineStart = section.start + section.body.indexOf(existingMatch[0]);
    content =
      content.slice(0, lineStart) + headerLine + content.slice(lineStart + existingMatch[0].length);
  } else {
    const before = content.slice(0, section.end).trimEnd();
    const after = content.slice(section.end);
    content = before + '\n' + headerLine + '\n' + after;
  }

  writeFileSync(configPath, content, 'utf-8');
}
