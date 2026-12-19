import { describe, it, expect } from 'bun:test';
import {
  createSession,
  navigateToPlugins,
  selectIdeAndOnboard,
  readInvocation,
} from '@spotify-confidence/testing/e2e';

const IDE_CASES = [
  {
    name: 'Claude Code',
    downPresses: 0,
    command: 'claude',
    expectedArgs: ['--print', '--output-format', 'stream-json', '--verbose'],
    expectedPromptSnippets: [
      'Confidence SDK',
      'skills/analyze-project/SKILL.md',
      'existing codebase',
      'mcp__confidence-flags__',
    ],
  },
  {
    name: 'Cursor',
    // Cursor is only offered without `grok`: it has been superseded by Grok Build.
    ideCommands: ['claude', 'cursor', 'codex'],
    downPresses: 1,
    command: 'cursor',
    expectedArgs: ['--print', '--output-format', 'stream-json', '--approve-mcps', '--auto-review'],
    expectedPromptSnippets: [
      'Confidence SDK',
      'skills/analyze-project/SKILL.md',
      'existing codebase',
      'mcp__confidence-flags__',
    ],
    firstArg: 'agent',
  },
  {
    name: 'Codex',
    downPresses: 1,
    command: 'codex',
    expectedArgs: [
      'exec',
      '--json',
      '--sandbox',
      'danger-full-access',
      '-c',
      'shell_environment_policy.inherit=core',
      '-',
    ],
    expectedPromptSnippets: [
      'Confidence SDK',
      'skills/analyze-project/SKILL.md',
      'existing codebase',
      'confidence-flags:',
    ],
  },
  {
    name: 'Grok Build',
    downPresses: 2,
    command: 'grok',
    env: { XAI_API_KEY: 'test-key' },
    expectedArgs: [
      '--prompt-file',
      '--output-format',
      'stream-json',
      '--permission-mode',
      'dontAsk',
    ],
    expectedPromptSnippets: [
      'Confidence SDK',
      'skills/analyze-project/SKILL.md',
      'existing codebase',
      'confidence-flags__',
    ],
  },
] as const;

describe.each(IDE_CASES)('$name onboarding invocation', (ide) => {
  it(`spawns ${ide.command} with the correct args and onboarding prompt`, async () => {
    using session = createSession({
      ideCommands: 'ideCommands' in ide ? ide.ideCommands : undefined,
      env: 'env' in ide ? ide.env : undefined,
    });

    await navigateToPlugins(session);
    await selectIdeAndOnboard(session, ide.downPresses);

    const invocation = readInvocation(session.cwd);

    expect(invocation.command).toBe(ide.command);
    for (const arg of ide.expectedArgs) {
      expect(invocation.args).toContain(arg);
    }
    if ('firstArg' in ide) {
      expect(invocation.args[0]).toBe(ide.firstArg);
    }
    for (const snippet of ide.expectedPromptSnippets) {
      expect(invocation.prompt).toContain(snippet);
    }
    expect(invocation.prompt).toContain(session.cwd);
  });
});
