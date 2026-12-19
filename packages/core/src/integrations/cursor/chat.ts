import { chatPromptArgs, spawnChat } from '../chat.js';
import type { ChatOpts } from '../types.js';

export function launchChat(opts: ChatOpts): void {
  spawnChat('cursor', opts, (chat) => ['agent', ...chatPromptArgs(chat), '--approve-mcps']);
}
