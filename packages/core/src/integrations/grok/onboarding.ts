import type { ChildProcess } from 'node:child_process';
import { runOnboardingProcess } from '../onboarding-process.js';
import type { OnboardingOpts, OnboardingCallbacks } from '../types.js';

// The `streaming-json` event schema is undocumented, so onboarding reads plain text output.
export function runOnboarding(
  opts: OnboardingOpts,
  callbacks: OnboardingCallbacks,
): ChildProcess | null {
  return runOnboardingProcess(
    {
      bin: 'grok',
      args: ['-p', opts.prompt, '--output-format', 'plain', '--always-approve', '--no-auto-update'],
      parseLine: (line) => [line],
    },
    opts,
    callbacks,
  );
}
