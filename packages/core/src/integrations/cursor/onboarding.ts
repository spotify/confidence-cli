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
      bin: 'cursor',
      args: [
        'agent',
        '--print',
        '--output-format',
        'stream-json',
        '--approve-mcps',
        '--auto-review',
        '--trust',
        opts.prompt,
      ],
      parseLine: streamJsonTextLines,
    },
    opts,
    callbacks,
  );
}
