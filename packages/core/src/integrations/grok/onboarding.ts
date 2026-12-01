import type { ChildProcess } from 'node:child_process';
import { runOnboardingProcess } from '../onboarding-process.js';
import type { OnboardingOpts, OnboardingCallbacks } from '../types.js';
import { GROK_CLI } from './cli.js';

// The `streaming-json` event schema is undocumented, so onboarding reads plain text output.
export function runOnboarding(
  opts: OnboardingOpts,
  callbacks: OnboardingCallbacks,
): ChildProcess | null {
  return runOnboardingProcess(
    {
      bin: GROK_CLI,
      args: ['-p', opts.prompt, '--output-format', 'plain', '--always-approve', '--no-auto-update'],
      parseLine: (line) => [line],
    },
    opts,
    callbacks,
  );
}
