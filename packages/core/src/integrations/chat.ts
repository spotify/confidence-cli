import type { IdeId } from '@spotify-confidence/shared-kernel';
import { getIntegration } from './registry.js';

export type ChatSessionOpts = {
  ide: IdeId;
  systemPrompt: string;
  projectDir: string;
  token?: string;
};

export function launchChatSession({ ide, systemPrompt, projectDir, token }: ChatSessionOpts): void {
  getIntegration(ide).launchChat({ systemPrompt, cwd: projectDir, token });
}
