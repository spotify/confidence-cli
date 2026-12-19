import { CHAT_PROMPT_FILE, ONBOARDING_INVOCATION_FILE, RESOLVE_PROMPT_SNIPPET } from './files.js';
import { streamEventsSnippet } from './streaming.js';

export const CODEX_SCRIPT = `#!/usr/bin/env bun
const fs = require('fs');
const path = require('path');
const args = process.argv.slice(2);
${RESOLVE_PROMPT_SNIPPET}

if (args[0] === '--version') {
  process.stdout.write('codex-cli 99.0.0\\n');
  process.exit(0);
}

if (args[0] === 'login') {
  process.exit(0);
}

if (args[0] === 'mcp') {
  process.exit(0);
}

if (args[0] === 'plugin') {
  if (process.env.E2E_PLUGIN_INSTALL_FAIL) process.exit(1);
  process.exit(0);
}

if (args[0] === 'exec') {
  const prompt = fs.readFileSync(0, 'utf-8');
  fs.writeFileSync(
    path.join(process.cwd(), '${ONBOARDING_INVOCATION_FILE}'),
    JSON.stringify({ command: 'codex', args, prompt }),
    'utf-8'
  );
${streamEventsSnippet('codex')}
} else {
  fs.writeFileSync(path.join(process.cwd(), '${CHAT_PROMPT_FILE}'), resolvePrompt(args[0]), 'utf-8');
  process.exit(0);
}
`;
