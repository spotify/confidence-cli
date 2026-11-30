import { CHAT_PROMPT_FILE, ONBOARDING_INVOCATION_FILE } from './files.js';
import { streamEventsSnippet } from './streaming.js';

export const CODEX_SCRIPT = `#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const args = process.argv.slice(2);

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
  let input = '';
  process.stdin.setEncoding('utf-8');
  process.stdin.on('data', (chunk) => { input += chunk; });
  process.stdin.on('end', () => {
    fs.writeFileSync(
      path.join(process.cwd(), '${ONBOARDING_INVOCATION_FILE}'),
      JSON.stringify({ command: 'codex', args, prompt: input }),
      'utf-8'
    );
${streamEventsSnippet('codex')}
  });
  return;
}

if (args[0] === '-C') {
  const prompt = args[2] || '';
  fs.writeFileSync(path.join(process.cwd(), '${CHAT_PROMPT_FILE}'), prompt, 'utf-8');
  process.exit(0);
}
`;
