import { runOnboardingProcess } from '../onboarding-process.js';
import { streamJsonTextLines } from '../stream-json.js';
import type { OnboardingOpts, OnboardingCallbacks, OnboardingRun } from '../types.js';

export function runOnboarding(
  opts: OnboardingOpts,
  callbacks: OnboardingCallbacks,
): OnboardingRun | null {
  return runOnboardingProcess(
    {
      bin: 'claude',
      // Print mode reads the prompt from stdin (code.claude.com/docs/en/headless).
      args: ['--print', '--output-format', 'stream-json', '--verbose'],
      promptOnStdin: true,
      parseLine: streamJsonTextLines,
    },
    opts,
    callbacks,
  );
}
