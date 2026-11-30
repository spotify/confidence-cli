import { checkCli } from '../cli-version.js';

export function prepare(): Promise<void> {
  return checkCli({
    bin: 'claude',
    versionArgs: ['--version'],
    minVersion: [2, 1, 212],
    notFoundMessage:
      'Claude Code CLI not found. Install it from: https://docs.anthropic.com/en/docs/claude-code/getting-started',
    outdatedMessage: (min, found) =>
      `Claude Code ${min} or later is required (found ${found}).\nUpdate with: npm update -g @anthropic-ai/claude-code`,
  });
}
