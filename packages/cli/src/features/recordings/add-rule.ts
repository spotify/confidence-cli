import { addRecordingRule } from './api.js';
import { printMcpResult } from '@output/index.js';
import { withCrossCutting } from '@composition';
import { dryRunGuard, requireKeys, validateRange } from '@utils/index.js';
import { resolveInput } from '@input/index.js';

type RuleParams = {
  policy: string;
  'display-name': string;
  'targeting-key': string;
  'audience-percentage': number;
  'sample-rate': number;
  enabled: boolean;
};

function resolveAddRuleInput(argv: Record<string, unknown>): RuleParams {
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
  return params;
}

export const addRule = withCrossCutting(
  resolveAddRuleInput,
  async function addRule(argv, token, params) {
    const payload = {
      recordingPolicy: params.policy,
      displayName: params['display-name'],
      targetingKeySelector: params['targeting-key'],
      stableAudiencePercentage: params['audience-percentage'],
      sessionSampleRate: params['sample-rate'],
      enabled: params.enabled,
    };
    if (dryRunGuard(argv, payload)) return;

    const result = await addRecordingRule(token, payload);
    printMcpResult(result, argv);
  },
);
