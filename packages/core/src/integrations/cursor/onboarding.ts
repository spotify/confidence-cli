import { runOnboardingProcess } from '../onboarding-process.js';
import { followPromptFile, writePromptFile } from '../prompt-file.js';
import { streamJsonTextLines } from '../stream-json.js';
import type { OnboardingOpts, OnboardingCallbacks, OnboardingRun } from '../types.js';

export function runOnboarding(
  opts: OnboardingOpts,
  callbacks: OnboardingCallbacks,
): OnboardingRun | null {
  return runOnboardingProcess(
    {
      bin: 'cursor',
      args: () => [
        'agent',
        '--print',
        '--output-format',
        'stream-json',
        '--approve-mcps',
        '--auto-review',
        '--trust',
        followPromptFile(writePromptFile(opts.projectDir, 'onboarding-prompt', opts.prompt)),
      ],
      parseLine: streamJsonTextLines,
    },
    opts,
    callbacks,
  );
}
