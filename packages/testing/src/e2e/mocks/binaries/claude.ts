import { CHAT_PROMPT_FILE, ONBOARDING_INVOCATION_FILE, RESOLVE_PROMPT_SNIPPET } from './files.js';
import { streamEventsSnippet } from './streaming.js';

export const CLAUDE_SCRIPT = `#!/usr/bin/env bun
const fs = require('fs');
const path = require('path');
const args = process.argv.slice(2);
${RESOLVE_PROMPT_SNIPPET}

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

if (args.includes('--print')) {
  // Print mode: the prompt comes on stdin.
  const prompt = fs.readFileSync(0, 'utf-8');
  fs.writeFileSync(
    path.join(process.cwd(), '${ONBOARDING_INVOCATION_FILE}'),
    JSON.stringify({ command: 'claude', args, prompt }),
    'utf-8'
  );
${streamEventsSnippet('claude')}
} else if (args.includes('--append-system-prompt-file')) {
  const system = fs.readFileSync(path.join(process.cwd(), args[args.indexOf('--append-system-prompt-file') + 1]), 'utf-8');
  const prompt = [system, resolvePrompt(args[args.length - 1])].join('\\n\\n');
  fs.writeFileSync(path.join(process.cwd(), '${CHAT_PROMPT_FILE}'), prompt, 'utf-8');
  process.exit(0);
}
`;
