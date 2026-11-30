import { printMcpResult } from '@output/index.js';
import { withCrossCutting } from '@composition';
import { dryRunGuard } from '@utils/index.js';
import { callWarehouseConfigTool, type WarehouseConfigTool } from './api.js';
import { resolveWarehouseConfig } from './utils.js';

function createWithConfig(tool: Exclude<WarehouseConfigTool, 'validateWarehouseConfig'>) {
  const named = {
    async [tool](argv: Record<string, unknown>, token: string) {
      const config = resolveWarehouseConfig(argv);
      if (dryRunGuard(argv, config)) return;

      printMcpResult(await callWarehouseConfigTool(token, tool, config), argv);
    },
  };
  return withCrossCutting(named[tool]);
}

export const createWarehouseCmd = createWithConfig('createWarehouse');
export const createFlagAppliedConnectionCmd = createWithConfig('createFlagAppliedConnection');
export const createEventConnectionCmd = createWithConfig('createEventConnection');
