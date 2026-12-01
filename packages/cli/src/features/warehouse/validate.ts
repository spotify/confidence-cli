import {
  extractFlags,
  markFailed,
  isJsonOutput,
  message,
  parseMcpJson,
  print,
} from '@output/index.js';
import { withCrossCutting } from '@composition';
import { callWarehouseConfigTool } from './api.js';
import { resolveWarehouseConfig } from './utils.js';

type ValidationCheck = {
  key: string;
  description: string;
  success: boolean;
  error?: string;
};

type ValidateResponse = {
  successful: boolean;
  validation: ValidationCheck[];
  configurationResponse?: unknown;
};

type ValidationRow = {
  status: string;
  key: string;
  description: string;
  error: string;
};

export const validateConfig = withCrossCutting(
  resolveWarehouseConfig,
  async function validateConfig(argv, token, config) {
    const result = await callWarehouseConfigTool(token, 'validateWarehouseConfig', config);
    const data = parseMcpJson<ValidateResponse>(result);
    if (!data) return;

    if (!data.successful) {
      markFailed();
    }

    const flags = extractFlags(argv);
    if (!isJsonOutput(flags))
      message(data.successful ? 'Validation passed.' : 'Validation failed.');

    print<ValidationRow>({
      data: (data.validation ?? []).map((v) => ({
        status: v.success ? 'PASS' : 'FAIL',
        key: v.key,
        description: v.description,
        error: v.error ?? '',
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
  },
);
