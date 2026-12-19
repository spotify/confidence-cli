import { runOnboardingProcess } from '../onboarding-process.js';
import type { OnboardingOpts, OnboardingCallbacks, OnboardingRun } from '../types.js';
import { parseJson } from '../utils.js';

type CodexEvent = {
  type: string;
  item?: {
    type: string;
    text?: string;
  };
};

function agentMessageLines(line: string): string[] {
  const event = parseJson<CodexEvent>(line);
  if (event?.type !== 'item.completed' || event.item?.type !== 'agent_message') return [];
  return (event.item.text ?? '').split('\n');
}

export function runOnboarding(
  opts: OnboardingOpts,
  callbacks: OnboardingCallbacks,
): OnboardingRun | null {
  return runOnboardingProcess(
    {
      bin: 'codex',
      args: [
        'exec',
        '--json',
        '--sandbox',
        'danger-full-access',
        '-c',
        // Unquoted: -c values that aren't TOML are read as strings, and a quote can't go to a .cmd shim.
        'shell_environment_policy.inherit=core',
        '-',
      ],
      promptOnStdin: true,
      parseLine: agentMessageLines,
    },
    opts,
    callbacks,
  );
}
