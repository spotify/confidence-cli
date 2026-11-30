import { CONFIDENCE_DOCS_URL, SKILL_NAMES, type SkillName } from '@spotify-confidence/core';

export type ChatPromptInput = {
  codeChanges: string[];
  reportFile: string | null;
  connectedMcps: string[];
  pluginInstalled: boolean;
  skillInvocation: (skill: SkillName) => string;
};

export function buildChatPrompt(input: ChatPromptInput): string {
  const { codeChanges, reportFile, connectedMcps, pluginInstalled, skillInvocation } = input;
  const lines =
    codeChanges.length <= 0
      ? [`I'd like to integrate Confidence into this project.`]
      : [
          `I just set up Confidence in this project using the quickstart wizard.`,
          'Changes made:',
          ...codeChanges.map((change) => `- ${change}`),
        ];

  if (reportFile) {
    lines.push('', `A detailed report is in ${reportFile}.`);
  }

  if (connectedMcps.length === 0) {
    lines.push(
      '',
      `Note: I don't have Confidence MCP tools connected. Please fetch the latest Confidence docs from ${CONFIDENCE_DOCS_URL} when you need SDK references or integration guides.`,
    );
  }

  if (codeChanges.length > 0) {
    lines.push(
      'Help me with next steps — creating feature flags, adding targeting rules, setting up experiments, etc.',
    );

    if (pluginInstalled) {
      const skills = SKILL_NAMES.map((name) => `\`${skillInvocation(name)}\``).join(', ');
      lines.push(
        `The Confidence AI plugin is installed with the following skills: ${skills}.`,
        'Use these skills for Confidence-related tasks like setting up a data warehouse, migrating from other providers, or instrumenting events.',
      );
    }
  }

  return lines.join('\n');
}
