import {
  followInstruction,
  warehouseSkillName,
  type WarehouseType,
} from '@spotify-confidence/core';
import { launchSkillChat } from '@features/ide/index.js';
import { validateWarehouseType } from './utils.js';

function buildSetupPrompt(warehouseType: WarehouseType): string {
  const skillRef = followInstruction(warehouseSkillName(warehouseType));
  return `Set up a ${warehouseType} data warehouse for Confidence experimentation analytics.
${skillRef} step by step: collect configuration, validate, create the warehouse, set up connectors, and verify the pipeline.
Use the Confidence CLI ("confidence warehouse --help" lists the commands) for all warehouse operations.`;
}

export async function runWarehouseSetup(argv: Record<string, unknown>): Promise<void> {
  const warehouseType = validateWarehouseType(argv['warehouse-type'] as string);
  await launchSkillChat(argv, buildSetupPrompt(warehouseType));
}
