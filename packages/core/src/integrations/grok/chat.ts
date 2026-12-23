import { spawnChat } from '../chat.js';
import type { ChatOpts } from '../types.js';
import { GROK_CLI } from './cli.js';

export function launchChat(opts: ChatOpts): void {
  spawnChat(GROK_CLI, opts);
}
