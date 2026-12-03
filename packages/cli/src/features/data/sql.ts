import { requireString } from '@spotify-confidence/core';
import {
  allowOnly,
  getOperation,
  readJsonObject,
  resourceName,
  runRestOperation,
} from '@network/rest/index.js';
import {
  MAX_WAIT_SECONDS,
  previewSqlOperation,
  schemaOnly,
  SQL_JOBS,
  withStateName,
} from './api.js';

export async function previewSqlCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => {
    const input = readJsonObject(argv['from-file'], 'SQL preview input');
    allowOnly(input, ['query'], 'SQL preview input');
    const query = requireString(input.query, 'query');
    const timeout = argv.timeout;
    if (typeof timeout !== 'number' || !(timeout > 0) || timeout > MAX_WAIT_SECONDS) {
      throw new Error(
        `--timeout must be a positive number of seconds, at most ${MAX_WAIT_SECONDS}.`,
      );
    }
    return previewSqlOperation({ query, wait: argv.wait === true, timeoutSeconds: timeout });
  });
}

export async function sqlStatusCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () =>
    getOperation(SQL_JOBS, resourceName(argv, SQL_JOBS), withStateName),
  );
}

export async function sqlSchemaCmd(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () =>
    getOperation(SQL_JOBS, resourceName(argv, SQL_JOBS), schemaOnly),
  );
}
