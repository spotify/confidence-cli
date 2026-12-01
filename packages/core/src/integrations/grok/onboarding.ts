import type { ChildProcess } from 'node:child_process';
import { runOnboardingProcess } from '../onboarding-process.js';
import { streamJsonTextLines } from '../stream-json.js';
import type { OnboardingOpts, OnboardingCallbacks } from '../types.js';
import { GROK_CLI } from './cli.js';

export function runOnboarding(
  opts: OnboardingOpts,
  callbacks: OnboardingCallbacks,
): ChildProcess | null {
  return runOnboardingProcess(
    {
      bin: GROK_CLI,
      args: [
        '-p',
        opts.prompt,
        '--output-format',
        'stream-json',
        '--always-approve',
        '--no-auto-update',
      ],
      parseLine: streamJsonTextLines,
    },
    opts,
    callbacks,
  );
}
