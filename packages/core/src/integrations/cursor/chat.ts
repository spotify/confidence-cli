import { spawnChat } from '../chat.js';
import type { ChatOpts } from '../types.js';

export function launchChat({ userPrompt, systemPrompt, cwd }: ChatOpts): void {
  const prompt = [systemPrompt, userPrompt].filter(Boolean).join('\n\n');

  spawnChat('cursor', ['agent', prompt, '--approve-mcps'], { cwd });
}
