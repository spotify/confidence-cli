#!/usr/bin/env node
const fs = require('fs');
const path = process.argv[2];

let content = fs.readFileSync(path, 'utf-8');
const servers = ['confidence-flags', 'confidence-docs'];
let changed = false;
const removed = [];

for (const server of servers) {
  const own = (header) =>
    header === `[mcp_servers.${server}]` || header.startsWith(`[mcp_servers.${server}.`);
  const kept = [];
  let skipping = false;
  let found = false;
  for (const line of content.split('\n')) {
    const header = line.trim();
    if (header.startsWith('[')) skipping = own(header);
    if (skipping) found = true;
    else kept.push(line);
  }
  if (!found) continue;

  content = kept
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  changed = true;
  removed.push(server);
}

if (!changed) process.exit(0);

if (!content) {
  fs.unlinkSync(path);
  console.log('deleted:' + removed.join(','));
} else {
  fs.writeFileSync(path, content + '\n');
  console.log('cleaned:' + removed.join(','));
}
