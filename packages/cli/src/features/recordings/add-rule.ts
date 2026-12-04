import { runRestOperation } from '@network/rest/index.js';
import { resolveInput } from '@input/index.js';
import { requireKeys, validateRange } from '@utils/index.js';
import { addRuleOperation } from './api.js';

type RuleParams = {
  policy: string;
  'display-name': string;
  'targeting-key': string;
  'audience-percentage': number;
  'sample-rate': number;
  enabled: boolean;
};

export async function addRule(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => {
    const params = resolveInput<RuleParams>(argv, [
      'policy',
      'display-name',
      'targeting-key',
      'audience-percentage',
      'sample-rate',
      'enabled',
    ]);
    requireKeys(params, ['policy', 'targeting-key']);
    validateRange(params['audience-percentage'], 'audience-percentage', 0, 100);
    validateRange(params['sample-rate'], 'sample-rate', 0, 1);
    return addRuleOperation({
      policy: params.policy,
      displayName: params['display-name'],
      targetingKey: params['targeting-key'],
      audiencePercentage: params['audience-percentage'],
      sampleRate: params['sample-rate'],
      enabled: params.enabled === true,
    });
  });
}
