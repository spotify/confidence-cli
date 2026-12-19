import { CHAT_PROMPT_FILE, ONBOARDING_INVOCATION_FILE, RESOLVE_PROMPT_SNIPPET } from './files.js';
import { streamEventsSnippet } from './streaming.js';

export const GROK_SCRIPT = `#!/usr/bin/env bun
const fs = require('fs');
const path = require('path');
const args = process.argv.slice(2);
${RESOLVE_PROMPT_SNIPPET}

if (args[0] === 'plugin' || args[0] === 'mcp') {
  if (args[0] === 'plugin' && args[1] === 'install' && process.env.E2E_PLUGIN_INSTALL_FAIL) {
    process.exit(1);
  }
  if (args.includes('--json')) process.stdout.write('[]\\n');
  process.exit(0);
} else if (args.includes('--prompt-file')) {
  const prompt = fs.readFileSync(path.join(process.cwd(), args[args.indexOf('--prompt-file') + 1]), 'utf-8');
  fs.writeFileSync(
    path.join(process.cwd(), '${ONBOARDING_INVOCATION_FILE}'),
    JSON.stringify({ command: 'grok', args, prompt }),
    'utf-8'
  );
${streamEventsSnippet('claude')}
} else {
  const prompt = resolvePrompt(args[args.length - 1]);
  fs.writeFileSync(path.join(process.cwd(), '${CHAT_PROMPT_FILE}'), prompt, 'utf-8');
  process.exit(0);
}
`;
