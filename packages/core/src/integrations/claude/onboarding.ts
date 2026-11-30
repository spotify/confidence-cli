import type { ChildProcess } from 'node:child_process';
import { runOnboardingProcess } from '../onboarding-process.js';
import { streamJsonTextLines } from '../stream-json.js';
import type { OnboardingOpts, OnboardingCallbacks } from '../types.js';

export function runOnboarding(
  opts: OnboardingOpts,
  callbacks: OnboardingCallbacks,
): ChildProcess | null {
  return runOnboardingProcess(
    {
      bin: 'claude',
      args: ['--print', '--output-format', 'stream-json', '--verbose', opts.prompt],
      parseLine: streamJsonTextLines,
    },
    opts,
    callbacks,
  );
}
