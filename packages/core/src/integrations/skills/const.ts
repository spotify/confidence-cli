export const WAREHOUSE_TYPES = ['bigquery', 'databricks', 'redshift', 'snowflake'] as const;

export type SkillName = (typeof SKILL_NAMES)[number];

export type WarehouseType = (typeof WAREHOUSE_TYPES)[number];

export function warehouseSkillName(type: WarehouseType) {
  return `setup-warehouse-${type}` as const;
}

export const SKILL_NAMES = [
  'analyze-project',
  'explore-metric',
  'instrument-events',
  'onboard-confidence',
  'onboard-confidence-dry-run',
  'setup-session-recording',
  'setup-warehouse',
  ...WAREHOUSE_TYPES.map(warehouseSkillName),
  'migrate-eppo',
  'migrate-optimizely',
  'migrate-posthog',
  'migrate-statsig',
] as const;
