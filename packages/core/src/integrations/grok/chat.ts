import { spawnChat } from '../chat.js';
import type { ChatOpts } from '../types.js';
import { tokenEnv } from '../utils.js';
import { GROK_CLI } from './cli.js';

// Grok Build documents no positional initial prompt, so both prompts go in as extra
// system-prompt rules (`--rules`) and the user starts the conversation.
export function launchChat({ userPrompt, systemPrompt, cwd, token }: ChatOpts): void {
  const rules = [systemPrompt, userPrompt && `The user wants to: ${userPrompt}`]
    .filter(Boolean)
    .join('\n\n');

  spawnChat(GROK_CLI, rules ? ['--rules', rules] : [], { cwd, env: tokenEnv(token) });
}
