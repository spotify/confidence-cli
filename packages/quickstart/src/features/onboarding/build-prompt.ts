import { getGoal, type IdeId, type OnboardingGoal } from '@spotify-confidence/shared-kernel';
import { addIf, conjoin } from '@spotify-confidence/core';
import { buildToolVars } from './tool-vars.js';
import { preflight } from './sections/preflight.js';
import { scaffold } from './sections/scaffold.js';
import { integrateFeatureFlags } from './sections/feature-flags.js';
import { integrateRecording } from './sections/recording.js';
import { instrumentEvents } from './sections/event-tracking.js';
import { generateReport } from './sections/report.js';
import { summary, rules } from './sections/summary.js';

type PromptOptions = {
  framework: string;
  projectDir: string;
  ide: IdeId;
  isEmptyProject?: boolean;
  goals?: OnboardingGoal[];
  hasProviders?: boolean;
};

export function buildOnboardingPrompt({
  framework,
  projectDir,
  ide,
  isEmptyProject = false,
  goals = ['feature-flags'],
  hasProviders = false,
}: PromptOptions): string {
  const steps = new StepCounter(isEmptyProject ? 2 : 1);
  const tools = buildToolVars(ide);

  const sections = [
    preamble(framework, projectDir, isEmptyProject, goals),
    preflight(tools),

    addIf(isEmptyProject, () => scaffold(framework, steps.next())),
    ...Object.entries(GOAL_SECTIONS).map(([goal, section]) =>
      addIf(goals.includes(goal as OnboardingGoal), () =>
        section(framework, steps.next(), isEmptyProject),
      ),
    ),

    generateReport({
      step: steps.next(),
      goals,
      isEmptyProject,
      hasProviders,
    }),

    summary(steps.next()),
    rules(),
  ];

  return sections.filter(Boolean).join('\n\n');
}

type GoalSection = (framework: string, step: number, isEmptyProject: boolean) => string;

/** Prompt sections in the order the agent runs them. */
const GOAL_SECTIONS: Record<OnboardingGoal, GoalSection> = {
  'feature-flags': integrateFeatureFlags,
  'session-recordings': integrateRecording,
  'event-tracking': instrumentEvents,
};

class StepCounter {
  current: number;
  constructor(start: number) {
    this.current = start;
  }
  next(): number {
    return ++this.current;
  }
}

function goalPreamble(goals: OnboardingGoal[]): string {
  return conjoin(goals.map((g) => getGoal(g).productName));
}

function preamble(
  framework: string,
  projectDir: string,
  isEmptyProject: boolean,
  goals: OnboardingGoal[],
): string {
  const action = isEmptyProject ? 'Generate a sample app and integrate' : 'Integrate';
  return `\
${action} ${goalPreamble(goals)} into a ${framework} project at ${projectDir}.
Follow these steps in order, printing a short status line before each one.`;
}
