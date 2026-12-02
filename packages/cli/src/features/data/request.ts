import { inspect } from 'node:util';

import { apiFailure, isRecord, requireString } from '@spotify-confidence/core';
import { confirmOrForce, extractFlags, isJsonOutput, print } from '@output/index.js';
import { dryRunGuard, printApiError, requireAuth } from '@utils/index.js';
import type { DataOperation } from './operations.js';

export async function executeDataRequest(
  argv: Record<string, unknown>,
  build: () => DataOperation,
): Promise<void> {
  try {
    const operation = build();
    const { request, local } = operation;
    if (dryRunGuard(argv, local ? { request, local } : { request })) return;
    if (operation.confirm !== undefined && !(await confirmOrForce(argv, operation.confirm))) return;

    const profile =
      argv.profile === undefined ? undefined : requireString(argv.profile, '--profile');
    const token = await requireAuth(profile);
    if (!token) return;
    const result = await operation.run(token);
    if (!result.ok) {
      printApiError(result);
      return;
    }
    printResult(result.data, argv, operation.list);
  } catch (err) {
    printApiError(apiFailure(err instanceof Error ? err.message : 'Data request failed.'));
  }
}

function printResult(
  data: unknown,
  argv: Record<string, unknown>,
  list?: DataOperation['list'],
): void {
  const flags = extractFlags(argv);
  const record = isRecord(data) ? data : { value: data };
  const items = list === undefined ? undefined : record[list.key];
  if (!Array.isArray(items) || isJsonOutput(flags)) {
    print({ data: mapValues(record, cell), json: data, flags });
    return;
  }

  const rows = items.filter(isRecord);
  const columns = list!.columns.filter((key) => rows.some((row) => row[key] !== undefined));
  const pageToken = record.nextPageToken;
  print({
    data: rows.map((row) => Object.fromEntries(columns.map((key) => [key, cell(row[key])]))),
    columns: columns.map((key) => ({ key, header: key })),
    flags,
    ...(typeof pageToken === 'string' && pageToken ? { nextPageToken: pageToken } : {}),
  });
}

function mapValues(
  record: Record<string, unknown>,
  fn: (value: unknown) => string,
): Record<string, string> {
  return Object.fromEntries(Object.entries(record).map(([key, value]) => [key, fn(value)]));
}

function cell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const nested = Array.isArray(value)
    ? value.some((item) => typeof item === 'object' && item !== null)
    : typeof value === 'object';
  return nested
    ? inspect(value, { depth: null, colors: false, breakLength: Infinity })
    : String(value);
}
