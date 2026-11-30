import { CONFIDENCE_DASHBOARD_URL } from '@spotify-confidence/core';
import type { OnboardingGoal } from '@spotify-confidence/shared-kernel';

export const REPORT_FILENAME = 'CONFIDENCE_QUICKSTART.md';

export type ReportTemplate = { start: string; end: string };

type GoalReport = {
  /** Resolves through a Confidence client keyed by a targeting key. */
  usesClient: boolean;
  createdRows: string[];
  fileChanges: string[];
  dependencies: string[];
  usage: string[];
  checklist: string[];
  finalChecks: string[];
  undo: string[];
};

/** Report content per goal, in the order it appears in the report. */
const GOAL_REPORTS: Record<OnboardingGoal, GoalReport> = {
  'feature-flags': {
    usesClient: true,
    createdRows: [
      '| Flag | <FLAG_NAME> |',
      '| Variants | <VARIANT_LIST> |',
      '| Default | <DEFAULT_VARIANT> (100% allocation) |',
    ],
    fileChanges: ['- `<aha target file>` — added flag evaluation'],
    dependencies: ['- `<feature flags SDK package name>`'],
    usage: ['- Flags stay on their default variant until you change them in Confidence'],
    checklist: [],
    finalChecks: ['- [ ] Confirm flags still resolve to their intended default variants'],
    undo: ['- Archive the flag in the Confidence UI'],
  },
  'session-recordings': {
    usesClient: true,
    createdRows: ['| Recording policy | <POLICY_NAME> |', '| Targeting key | <TARGETING_KEY> |'],
    fileChanges: ['- `<entry point file>` — added session recording provider'],
    dependencies: ['- `<session recording SDK package name>`'],
    usage: [
      '- <RECORDING_RULE_STATUS>',
      '- Recordings show up under **Recordings** in the Confidence UI',
      '- <RECORDING_CONSENT_STATUS>',
    ],
    checklist: [
      '- [ ] Run the app and confirm a session appears under **Recordings**',
      '- [ ] Mention session recording in your privacy policy and gate it behind user consent where required (for example, in the EU)',
      "- [ ] Lower the rule's session sample rate in Confidence before rolling out to production traffic",
    ],
    finalChecks: [],
    undo: ['- Disable the recording rule or archive the recording policy in the Confidence UI'],
  },
  'event-tracking': {
    usesClient: false,
    createdRows: [
      '| Event Definitions | <EVENT_COUNT> created |',
      '| Fact Tables | <FACT_TABLE_COUNT> auto-created |',
    ],
    fileChanges: ['- `<files with track() calls>` — added event tracking calls'],
    dependencies: ['- `<event tracking SDK package name>`'],
    usage: ['- Events are sent once the app runs with the client secret'],
    checklist: ['- [ ] Run the app and confirm events appear in Confidence'],
    finalChecks: [],
    undo: ['- Archive generated event definitions in the Confidence UI (if applicable)'],
  },
};

export function buildReportTemplate(goals: OnboardingGoal[]): ReportTemplate {
  const reports = Object.entries(GOAL_REPORTS)
    .filter(([goal]) => goals.includes(goal as OnboardingGoal))
    .map(([, report]) => report);
  return { start: buildTemplateStart(reports), end: buildTemplateEnd(reports) };
}

function collect(reports: GoalReport[], field: keyof Omit<GoalReport, 'usesClient'>): string[] {
  return reports.flatMap((r) => r[field]);
}

function buildTemplateStart(reports: GoalReport[]): string {
  const usesClient = reports.some((r) => r.usesClient);
  const createdRows = [
    ...(usesClient ? ['| Client | <CLIENT_NAME> |'] : []),
    ...collect(reports, 'createdRows'),
  ];
  const fileChanges = [
    '- `<.env file>` — added `<CLIENT_SECRET_ENV>`',
    '- `<entry point file>` — added SDK initialization',
    ...collect(reports, 'fileChanges'),
  ];

  return `\
\`\`\`markdown
# Confidence Quickstart Report

## What was created in Confidence

| | |
|---|---|
${createdRows.join('\n')}

## What changed in your codebase

**New/modified files:**

${fileChanges.join('\n')}
<!-- Only list files that were actually created or modified -->

**New dependencies:**

${collect(reports, 'dependencies').join('\n')}`;
}

function buildTemplateEnd(reports: GoalReport[]): string {
  const usesClient = reports.some((r) => r.usesClient);
  const usage = [
    `- Manage your setup at ${CONFIDENCE_DASHBOARD_URL}`,
    ...collect(reports, 'usage'),
  ];
  const checklist = [
    '- [ ] Check that `.env` is in `.gitignore` (so the secret stays out of git)',
    '- [ ] Add `<CLIENT_SECRET_ENV>` to your CI/staging/prod environment',
    ...collect(reports, 'checklist'),
    ...(usesClient
      ? [
          '- [ ] Verify the flag evaluation / recorder context supplies a stable value for the selected targeting key',
        ]
      : []),
    ...collect(reports, 'finalChecks'),
    '- [ ] Review the diff — make sure nothing unexpected was modified',
  ];
  const undo = [
    '- Revert the changed files (`git checkout` / `git stash`)',
    ...collect(reports, 'undo'),
  ];

  return `\
## How to use it

${usage.join('\n')}

## Before you merge

${checklist.join('\n')}

## Next steps

- [Manage your setup](${CONFIDENCE_DASHBOARD_URL})
- [SDK reference](<link from skill's integration guide for detected platform>)
- Set up a data warehouse → \`/setup-warehouse\`
- Migrate flags from another provider → \`/migrate-<provider>\` (for example, \`/migrate-statsig\`, \`/migrate-eppo\`)
- Preview and create metrics → \`/confidence:explore-metric\`
- Invite your team → \`/onboard-confidence invite-user\`
- Run an A/B experiment → \`/onboard-confidence learn\`

## To undo everything

${undo.join('\n')}
\`\`\``;
}
