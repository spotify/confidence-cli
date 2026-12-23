import { spawnChat } from '../chat.js';
import type { ChatOpts } from '../types.js';

export function launchChat(opts: ChatOpts): void {
  spawnChat('codex', opts);
}
