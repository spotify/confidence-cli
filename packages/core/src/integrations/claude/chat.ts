import { spawnChat } from '../chat.js';
import { followPromptFile, writePromptFile } from '../prompt-file.js';
import type { ChatOpts } from '../types.js';

function prepareArgs({ userPrompt, systemPrompt, cwd }: ChatOpts): string[] {
  const args: string[] = [];

  if (systemPrompt) {
    args.push(
      '--append-system-prompt-file',
      writePromptFile(cwd, 'agent-system-prompt', systemPrompt),
    );
  }
  if (userPrompt) args.push(followPromptFile(writePromptFile(cwd, 'agent-prompt', userPrompt)));

  return args;
}

export function launchChat(opts: ChatOpts): void {
  spawnChat('claude', opts, prepareArgs);
}
