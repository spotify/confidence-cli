import { spawnChat } from '../chat.js';
import type { ChatOpts } from '../types.js';
import { GROK_CLI } from './cli.js';

export function launchChat({ userPrompt, systemPrompt, cwd }: ChatOpts): void {
  const args: string[] = [];

  if (systemPrompt) args.push('--rules', systemPrompt);
  if (userPrompt) args.push(userPrompt);

  spawnChat(GROK_CLI, args, { cwd });
}
