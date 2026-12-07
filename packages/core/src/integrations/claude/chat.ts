import { spawnChat } from '../chat.js';
import type { ChatOpts } from '../types.js';

/** Ignores `token`: Claude reads MCP auth from the Authorization header in its own MCP config. */
export function launchChat({ userPrompt, systemPrompt, cwd }: ChatOpts): void {
  const args: string[] = [];

  if (systemPrompt) args.push('--append-system-prompt', systemPrompt);
  if (userPrompt) args.push(userPrompt);

  spawnChat('claude', args, { cwd });
}
