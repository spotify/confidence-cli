import { spawnChat } from '../chat.js';
import type { ChatOpts } from '../types.js';
import { tokenEnv } from '../utils.js';

export function launchChat({ userPrompt, systemPrompt, cwd, token }: ChatOpts): void {
  const prompt = [systemPrompt, userPrompt].filter(Boolean).join('\n\n');

  spawnChat('codex', ['-C', cwd, prompt], { cwd, env: tokenEnv(token) });
}
