import { spawn } from '../../exec/exec.js';
import type { ChatOpts } from '../types.js';
import { tokenEnv } from '../utils.js';

export function launchChat({ userPrompt, systemPrompt, cwd, token }: ChatOpts): void {
  const prompt = [systemPrompt, userPrompt].filter(Boolean).join('\n\n');

  spawn('cursor', ['agent', prompt, '--approve-mcps'], {
    cwd,
    stdio: 'inherit',
    detached: false,
    env: tokenEnv(token),
  });
}
