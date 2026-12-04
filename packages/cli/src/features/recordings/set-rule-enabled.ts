import { requireString } from '@spotify-confidence/core';
import { runRestOperation } from '@network/rest/index.js';
import { setRuleEnabledOperation } from './api.js';

function makeToggle(enabled: boolean) {
  return async function toggle(argv: Record<string, unknown>): Promise<void> {
    await runRestOperation(argv, () =>
      setRuleEnabledOperation(requireString(argv.rule, 'Rule'), enabled),
    );
  };
}

export const enableRule = makeToggle(true);
export const disableRule = makeToggle(false);
