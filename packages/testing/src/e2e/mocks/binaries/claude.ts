import { CHAT_PROMPT_FILE, ONBOARDING_INVOCATION_FILE } from './files.js';
import { streamEventsSnippet } from './streaming.js';

export const CLAUDE_SCRIPT = `#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const args = process.argv.slice(2);

if (args[0] === '--version') {
  process.stdout.write('99.0.0 (Claude Code)\\n');
  process.exit(0);
}

if (args[0] === 'mcp') {
  process.exit(0);
}

if (args[0] === 'plugin') {
  if (process.env.E2E_PLUGIN_INSTALL_FAIL) process.exit(1);
  process.exit(0);
}

if (args.includes('--append-system-prompt')) {
  const idx = args.indexOf('--append-system-prompt');
  const prompt = args[idx + 1] || '';
  fs.writeFileSync(path.join(process.cwd(), '${CHAT_PROMPT_FILE}'), prompt, 'utf-8');
  process.exit(0);
}

if (args.includes('--print')) {
  fs.writeFileSync(
    path.join(process.cwd(), '${ONBOARDING_INVOCATION_FILE}'),
    JSON.stringify({ command: 'claude', args, prompt: args[args.length - 1] }),
    'utf-8'
  );
${streamEventsSnippet('claude')}
}
`;
