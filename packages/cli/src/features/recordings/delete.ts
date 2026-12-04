import { requireString } from '@spotify-confidence/core';
import { isJsonOutput, message, print } from '@output/index.js';
import { runRestOperation, type RestOperation } from '@network/rest/index.js';
import { deletePolicyOperation, deleteRuleOperation, policyName } from './api.js';

function withDeletedMessage(operation: RestOperation, text: string): RestOperation {
  return {
    ...operation,
    render: (data, flags) => {
      if (isJsonOutput(flags)) print({ data: {}, json: data, flags });
      else message(text);
    },
  };
}

export async function deletePolicy(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => {
    const policy = requireString(argv.policy, 'Policy');
    return withDeletedMessage(
      deletePolicyOperation(policy, argv['with-rules'] === true),
      `Recording policy ${policyName(policy)} deleted.`,
    );
  });
}

export async function deleteRule(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => {
    const rule = requireString(argv.rule, 'Rule');
    return withDeletedMessage(
      deleteRuleOperation(rule),
      `Recording rule ${rule} deleted. The segment it used was kept.`,
    );
  });
}
