import { isRecord } from '@spotify-confidence/core';
import { markFailed, isJsonOutput, message, print, type FormatFlags } from '@output/index.js';
import { runRestOperation, send, type RestCall } from '@network/rest/index.js';
import { buildConfig } from './config.js';
import { resolveWarehouseConfig } from './utils.js';

type ValidationRow = {
  status: string;
  key: string;
  description: string;
  error: string;
};

function render(data: unknown, flags: FormatFlags): void {
  const response = isRecord(data) ? data : {};
  const successful = response.successful === true;
  if (!successful) markFailed();

  if (!isJsonOutput(flags)) message(successful ? 'Validation passed.' : 'Validation failed.');

  const checks = Array.isArray(response.validation) ? response.validation.filter(isRecord) : [];
  print<ValidationRow>({
    data: checks.map((check) => ({
      status: check.success === true ? 'PASS' : 'FAIL',
      key: String(check.key ?? ''),
      description: String(check.description ?? ''),
      error: String(check.error ?? ''),
    })),
    columns: [
      { key: 'status', header: 'Status', width: 6 },
      { key: 'key', header: 'Check', width: 20 },
      { key: 'description', header: 'Description' },
      { key: 'error', header: 'Error' },
    ],
    json: data,
    flags,
    empty: 'No validation checks returned.',
  });
}

export async function validateConfig(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => {
    const { warehouseType, config } = resolveWarehouseConfig(argv);
    const request: RestCall = {
      method: 'POST',
      path: '/v1/dataWarehouseConfig:validate',
      body: buildConfig('validate', warehouseType, config),
    };
    return { request, render, run: (token) => send(token, 'metrics', request) };
  });
}
