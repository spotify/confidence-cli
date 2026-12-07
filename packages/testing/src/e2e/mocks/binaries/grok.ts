import { CHAT_PROMPT_FILE, ONBOARDING_INVOCATION_FILE } from './files.js';
import { streamEventsSnippet } from './streaming.js';

export const GROK_SCRIPT = `#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const args = process.argv.slice(2);

if (args[0] === 'plugin' || args[0] === 'mcp') {
  if (args[0] === 'plugin' && args[1] === 'install' && process.env.E2E_PLUGIN_INSTALL_FAIL) {
    process.exit(1);
  }
  if (args.includes('--json')) process.stdout.write('[]\\n');
  process.exit(0);
} else if (args.includes('-p')) {
  fs.writeFileSync(
    path.join(process.cwd(), '${ONBOARDING_INVOCATION_FILE}'),
    JSON.stringify({ command: 'grok', args, prompt: args[args.indexOf('-p') + 1] }),
    'utf-8'
  );
${streamEventsSnippet('claude')}
} else {
  const prompt = args[args.length - 1] || '';
  fs.writeFileSync(path.join(process.cwd(), '${CHAT_PROMPT_FILE}'), prompt, 'utf-8');
  process.exit(0);
}
`;
