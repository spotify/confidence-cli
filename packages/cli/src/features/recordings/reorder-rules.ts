import { requireString } from '@spotify-confidence/core';
import { isJsonOutput, message, print } from '@output/index.js';
import { runRestOperation } from '@network/rest/index.js';
import { reorderRulesOperation } from './api.js';

export async function reorderRules(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => {
    const rules = Array.isArray(argv.rules) ? argv.rules.map(String) : [];
    return {
      ...reorderRulesOperation(requireString(argv.policy, '--policy'), rules),
      render: (data, flags) => {
        const { rules: ordered } = data as { rules: string[] };
        if (isJsonOutput(flags)) {
          print({ data: {}, json: data, flags });
          return;
        }
        message('Rules reordered. They are evaluated in this order:');
        ordered.forEach((rule, index) => message(`  ${index + 1}. ${rule}`));
      },
    };
  });
}
