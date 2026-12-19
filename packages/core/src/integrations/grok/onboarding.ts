import { MCP_SERVER_NAMES } from '../mcp/servers.js';
import { runOnboardingProcess } from '../onboarding-process.js';
import { writePromptFile } from '../prompt-file.js';
import { streamJsonTextLines } from '../stream-json.js';
import type { OnboardingOpts, OnboardingCallbacks, OnboardingRun } from '../types.js';
import { GROK_CLI } from './cli.js';
import { mcpToolName } from './naming.js';

const SDK_INSTALL_COMMANDS = [
  'npm install',
  'pnpm add',
  'yarn add',
  'bun add',
  'pip install',
  'poetry add',
  'go get',
];

// `dontAsk` denies anything not allowed here; Grok's read-only commands still run.
const ALLOWED_TOOLS = [
  'Edit',
  'Write',
  ...MCP_SERVER_NAMES.map((server) => `MCPTool(${mcpToolName(server, '*')})`),
  ...SDK_INSTALL_COMMANDS.map((command) => `Bash(${command}*)`),
];

export function runOnboarding(
  opts: OnboardingOpts,
  callbacks: OnboardingCallbacks,
): OnboardingRun | null {
  return runOnboardingProcess(
    {
      bin: GROK_CLI,
      args: () => [
        '--prompt-file',
        writePromptFile(opts.projectDir, 'onboarding-prompt', opts.prompt),
        '--output-format',
        'stream-json',
        '--permission-mode',
        'dontAsk',
        ...ALLOWED_TOOLS.flatMap((rule) => ['--allow', rule]),
        '--no-auto-update',
      ],
      parseLine: streamJsonTextLines,
    },
    opts,
    callbacks,
  );
}
