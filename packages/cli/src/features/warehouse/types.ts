export const WAREHOUSE_TYPES = ['bigquery', 'snowflake', 'databricks', 'redshift'] as const;

export type WarehouseType = (typeof WAREHOUSE_TYPES)[number];

export type WarehouseTypeParams = {
  'warehouse-type': string;
  'config-json': string;
};
