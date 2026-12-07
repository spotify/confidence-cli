import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

// Writes `[mcp_servers.<name>]` entries into Grok's config.toml in the shape `grok mcp add`
// writes (headers as a `[mcp_servers.<name>.headers]` sub-table). Writing the file directly
// keeps the access token off the command line, where other local users could see it.

function tomlString(value: string): string {
  return JSON.stringify(value);
}

/** Drops the server's table and its sub-tables, leaving everything else untouched. */
function withoutServer(content: string, serverName: string): string {
  const own = (header: string) =>
    header === `[mcp_servers.${serverName}]` || header.startsWith(`[mcp_servers.${serverName}.`);

  const kept: string[] = [];
  let skipping = false;
  for (const line of content.split('\n')) {
    const header = line.trim();
    if (header.startsWith('[')) skipping = own(header);
    if (!skipping) kept.push(line);
  }
  return kept.join('\n').trimEnd();
}

export function writeServer(opts: {
  configPath: string;
  serverName: string;
  url: string;
  headers: Readonly<Record<string, string>>;
}): void {
  const { configPath, serverName, url, headers } = opts;
  const content = existsSync(configPath) ? readFileSync(configPath, 'utf-8') : '';

  const lines = [`[mcp_servers.${serverName}]`, `url = ${tomlString(url)}`, 'enabled = true'];
  if (Object.keys(headers).length > 0) {
    lines.push('', `[mcp_servers.${serverName}.headers]`);
    for (const [key, value] of Object.entries(headers)) {
      lines.push(`${tomlString(key)} = ${tomlString(value)}`);
    }
  }

  const rest = withoutServer(content, serverName);
  mkdirSync(dirname(configPath), { recursive: true });
  writeFileSync(configPath, `${rest ? `${rest}\n\n` : ''}${lines.join('\n')}\n`, 'utf-8');
}
