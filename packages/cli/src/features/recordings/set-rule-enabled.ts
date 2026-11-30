import { setRecordingRuleEnabled } from '@network/index.js';
import { printMcpResult } from '@output/index.js';
import { withCrossCutting } from '@composition';
import { dryRunGuard } from '@utils/index.js';

function makeToggle(enabled: boolean) {
  return withCrossCutting(async function toggle(argv, token) {
    if (dryRunGuard(argv, { rule: argv.rule, enabled })) return;

    const result = await setRecordingRuleEnabled(token, argv.rule as string, enabled);
    printMcpResult(result, argv);
  });
}

export const enableRule = makeToggle(true);
export const disableRule = makeToggle(false);
