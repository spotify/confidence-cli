import { ensureJsonString, validateJsonString } from '@spotify-confidence/core';
import { createEventConnection } from '@network/index.js';
import { printMcpResult } from '@output/index.js';
import { withCrossCutting } from '@composition';
import { dryRunGuard, requireKeys } from '@utils/index.js';
import { resolveInput } from '@input/index.js';
import type { WarehouseTypeParams } from './types.js';
import { validateWarehouseType } from './utils.js';

export const createEventConnectionCmd = withCrossCutting(
  async function createEventConnectionCmd(argv, token) {
    const params = resolveInput<WarehouseTypeParams>(argv, ['warehouse-type', 'config-json']);
    requireKeys(params, ['warehouse-type', 'config-json']);

    const warehouseType = validateWarehouseType(params['warehouse-type']);
    const configJson = validateJsonString(ensureJsonString(params['config-json']));

    if (dryRunGuard(argv, { warehouseType, configJson })) return;

    const result = await createEventConnection(token, warehouseType, configJson);

    printMcpResult(result, argv);
  },
);
