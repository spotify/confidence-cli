import { isRecord } from '@spotify-confidence/core';
import { isJsonOutput, print, type FormatFlags } from '#output/index.js';

export type Render = (data: unknown, flags: FormatFlags) => void;

/** Prints a response as key-value pairs, or as JSON. */
export const renderRecord: Render = (data, flags) => {
  const record = isRecord(data) ? data : { value: data };
  print({ data: mapValues(record, cell), json: data, flags });
};

/** Prints the array at `key` as a table of the given columns that have values, or as JSON. */
export function renderList(key: string, columns: readonly string[]): Render {
  return (data, flags) => {
    const record = isRecord(data) ? data : {};
    const items = record[key];
    if (!Array.isArray(items) || isJsonOutput(flags)) {
      renderRecord(data, flags);
      return;
    }
    const rows = items.filter(isRecord);
    const shown = columns.filter((column) => rows.some((row) => row[column] !== undefined));
    const pageToken = record.nextPageToken;
    print({
      data: rows.map((row) =>
        Object.fromEntries(shown.map((column) => [column, cell(row[column])])),
      ),
      columns: shown.map((column) => ({ key: column, header: column })),
      flags,
      ...(typeof pageToken === 'string' && pageToken ? { nextPageToken: pageToken } : {}),
    });
  };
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
  if (!nested) return String(value).replace(/\r\n?|\n/g, '\\n');
  // Compact mode still inserts a line break before truncated array counts.
  return Bun.inspect(value, { depth: Infinity, colors: false, compact: true }).replace(
    /\r?\n\s*/g,
    ' ',
  );
}
