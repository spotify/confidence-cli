import { requireRecord, requireString } from '@spotify-confidence/core';
import { readJsonFile } from '@input/index.js';

export function readJsonObject(file: unknown, label: string): Record<string, unknown> {
  return requireRecord(readJsonFile(requireString(file, '--from-file')), label);
}

export function allowOnly(
  record: Record<string, unknown>,
  keys: readonly string[],
  label: string,
): void {
  const extra = Object.keys(record).filter((key) => !keys.includes(key));
  if (extra.length > 0) {
    throw new Error(`${label} accepts only ${keys.join(', ')}; remove ${extra.join(', ')}.`);
  }
}

export function rejectSkipSqlPreview(body: Record<string, unknown>): void {
  if (body.skipSqlPreview === true) {
    throw new Error('skipSqlPreview: true is not supported: the service must validate the SQL.');
  }
}
