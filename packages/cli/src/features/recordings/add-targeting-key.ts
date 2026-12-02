import { addContextField } from './api.js';
import { printMcpResult } from '@output/index.js';
import { withCrossCutting } from '@composition';
import { dryRunGuard, requireKeys } from '@utils/index.js';
import { resolveInput } from '@input/index.js';

type FieldParams = {
  'field-name': string;
  'field-type': string;
  'display-name': string | undefined;
  'is-entity': boolean;
  'entity-reference': string | undefined;
  client: string[];
};

function resolveAddTargetingKeyInput(argv: Record<string, unknown>): FieldParams {
  const params = resolveInput<FieldParams>(argv, [
    'field-name',
    'field-type',
    'display-name',
    'is-entity',
    'entity-reference',
    'client',
  ]);
  requireKeys(params, ['field-name', 'field-type']);
  return params;
}

export const addTargetingKey = withCrossCutting(
  resolveAddTargetingKeyInput,
  async function addTargetingKey(argv, token, params) {
    const payload = {
      fieldName: params['field-name'],
      fieldType: params['field-type'],
      displayName: params['display-name'],
      isEntity: params['is-entity'],
      entityReference: params['entity-reference'],
      clients: params.client,
    };
    if (dryRunGuard(argv, payload)) return;

    const result = await addContextField(token, payload);
    printMcpResult(result, argv);
  },
);
