import { spawn } from '../exec/exec.js';
import { followPromptFile, writePromptFile } from './prompt-file.js';
import type { ChatOpts } from './types.js';

export function chatPromptArgs({ cwd, userPrompt, systemPrompt }: ChatOpts): string[] {
  const prompt = [systemPrompt, userPrompt].filter(Boolean).join('\n\n');
  return prompt ? [followPromptFile(writePromptFile(cwd, 'agent-prompt', prompt))] : [];
}

export function spawnChat(command: string, opts: ChatOpts, prepareArgs = chatPromptArgs): void {
  try {
    spawn(command, prepareArgs(opts), {
      cwd: opts.cwd,
      stdin: 'inherit',
      stdout: 'inherit',
      stderr: 'inherit',
    });
  } catch (error) {
    const err = error as NodeJS.ErrnoException;
    const reason =
      err.code === 'ENOENT' ? `the "${command}" command isn't on your PATH` : err.message;
    process.stderr.write(`Couldn't start ${command}: ${reason}.\n`);
    process.exitCode = 1;
  }
}
