import { CHAT_PROMPT_FILE, ONBOARDING_INVOCATION_FILE } from './files.js';
import { streamEventsSnippet } from './streaming.js';

export const CURSOR_SCRIPT = `#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const args = process.argv.slice(2);

if (args[0] === '-v') {
  process.stdout.write('99.0.0\\n');
  process.exit(0);
} else if (args[0] === 'agent' && args[1] === 'status') {
  process.exit(0);
} else if (args[0] === 'agent' && args[1] === 'mcp') {
  process.exit(0);
} else if (args[0] === 'agent' && args[1] === 'plugin') {
  if (process.env.E2E_PLUGIN_INSTALL_FAIL) process.exit(1);
  process.exit(0);
} else if (args[0] === 'agent' && args.includes('--print')) {
  fs.writeFileSync(
    path.join(process.cwd(), '${ONBOARDING_INVOCATION_FILE}'),
    JSON.stringify({ command: 'cursor', args, prompt: args[args.length - 1] }),
    'utf-8'
  );
${streamEventsSnippet('claude')}
} else if (args[0] === 'agent') {
  const prompt = args[1] || '';
  fs.writeFileSync(path.join(process.cwd(), '${CHAT_PROMPT_FILE}'), prompt, 'utf-8');
  process.exit(0);
}
`;
