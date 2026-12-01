import { createAssignmentTable } from './api.js';
import { printMcpResult } from '@output/index.js';
import { withCrossCutting } from '@composition';
import { dryRunGuard, requireKeys } from '@utils/index.js';
import { resolveInput } from '@input/index.js';

type AssignmentTableParams = {
  'display-name': string;
  sql: string;
  'entity-column': string;
  'timestamp-column': string;
  'exposure-key-column': string;
  'variant-key-column': string;
};

const KEYS: (keyof AssignmentTableParams)[] = [
  'display-name',
  'sql',
  'entity-column',
  'timestamp-column',
  'exposure-key-column',
  'variant-key-column',
];

function resolveCreateAssignmentTableCmdInput(
  argv: Record<string, unknown>,
): AssignmentTableParams {
  const params = resolveInput<AssignmentTableParams>(argv, KEYS);
  requireKeys(params, KEYS);
  return params;
}

export const createAssignmentTableCmd = withCrossCutting(
  resolveCreateAssignmentTableCmdInput,
  async function createAssignmentTableCmd(argv, token, params) {
    const payload = {
      displayName: params['display-name'],
      sql: params.sql,
      entityColumn: params['entity-column'],
      timestampColumn: params['timestamp-column'],
      exposureKeyColumn: params['exposure-key-column'],
      variantKeyColumn: params['variant-key-column'],
    };
    if (dryRunGuard(argv, payload)) return;

    const result = await createAssignmentTable(token, payload);

    printMcpResult(result, argv);
  },
);
