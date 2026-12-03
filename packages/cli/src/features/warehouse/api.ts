import type { WarehouseType } from '@spotify-confidence/core';
import { send, type RestCall, type RestOperation } from '@network/rest/index.js';
import { buildConfig } from './config.js';

/** Checks a warehouse config without saving it; the response lists each check and whether it passed. */
export function validateConfigOperation(
  warehouseType: WarehouseType,
  config: Record<string, unknown>,
): RestOperation {
  const request: RestCall = {
    method: 'POST',
    path: '/v1/dataWarehouseConfig:validate',
    body: buildConfig('validate', warehouseType, config),
  };
  return { request, run: (token) => send(token, 'metrics', request) };
}
