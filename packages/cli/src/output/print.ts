import { extractText, isInteractive, type CallToolResult } from '@spotify-confidence/core';
import { resolveFormat, type OutputFormat } from './detect.js';
import { formatJson } from './json.js';
import { formatTable, type Column } from './table.js';

type KeyValuePair = {
  key: string;
  value: string;
};

export type FormatFlags = {
  json?: boolean;
  output?: OutputFormat;
};

type CommonPrintOpts = {
  flags: FormatFlags;
  empty?: string;
  /** Payload for JSON output when it differs from the rendered table data. */
  json?: unknown;
  nextPageToken?: string;
};

type PrintTableOpts<T extends Record<string, unknown>> = CommonPrintOpts & {
  data: T[];
  columns: Column<T>[];
};

type PrintKeyValueOpts = CommonPrintOpts & {
  data: Record<string, unknown>;
  columns?: [Column<KeyValuePair>, Column<KeyValuePair>];
};

const DETAIL_COLUMNS: [Column<KeyValuePair>, Column<KeyValuePair>] = [
  { key: 'key', header: 'Field', width: 14 },
  { key: 'value', header: 'Value' },
];

const CLIENT_LIST_ERROR = /^(.*?Available clients are: )(.+)$/s;

export function message(text: string): void {
  process.stdout.write(text + '\n');
}

export function error(text: string): void {
  process.stderr.write(text + '\n');
}

export function warn(text: string): void {
  process.stderr.write(`Warning: ${text}\n`);
}

export function hint(text: string): void {
  if (!isInteractive()) return;
  process.stdout.write(text + '\n');
}

/** Prints `text` to stderr and sets a failing exit code. Does not stop execution: return after it. */
export function markFailed(text?: string): void {
  if (text) error(text);
  process.exitCode = 1;
}

/** Fails with an error message, listing any "Available clients" one per line. */
export function markFailedWithError(text: string): void {
  const match = text.match(CLIENT_LIST_ERROR);
  if (!match) {
    markFailed(text);
    return;
  }

  const [, prefix, clientList] = match;
  markFailed(prefix.trim());
  for (const client of clientList.split(/,\s*/)) {
    error(`  ${client.trim()}`);
  }
}

export function extractFlags(argv: Record<string, unknown>): FormatFlags {
  return {
    json: argv.json as boolean | undefined,
    output: argv.output as OutputFormat | undefined,
  };
}

export function isJsonOutput(flags: FormatFlags): boolean {
  return resolveFormat(flags) === 'json';
}

export function printMcpResult(result: CallToolResult, argv: Record<string, unknown>): void {
  const text = extractText(result);
  if (isJsonOutput(extractFlags(argv))) {
    message(formatJson(safeParseJson(text)));
  } else {
    message(text);
  }
}

/** Parses an MCP tool's JSON text; prints the raw text and returns undefined when it isn't JSON. */
export function parseMcpJson<T>(result: CallToolResult): T | undefined {
  const text = extractText(result);
  try {
    return JSON.parse(text) as T;
  } catch {
    message(text);
    return undefined;
  }
}

function safeParseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export function print<T extends Record<string, unknown>>(opts: PrintTableOpts<T>): void;
export function print(opts: PrintKeyValueOpts): void;
export function print<T extends Record<string, unknown>>(
  opts: PrintTableOpts<T> | PrintKeyValueOpts,
): void {
  const { nextPageToken } = opts;

  if (isJsonOutput(opts.flags)) {
    const meta = nextPageToken ? { nextPageToken } : undefined;
    message(formatJson(opts.json !== undefined ? opts.json : opts.data, meta));
    return;
  }

  const rows = intoRows(opts.data) as T[];
  const columns = (opts.columns ?? DETAIL_COLUMNS) as Column<T>[];
  message(rows.length === 0 ? (opts.empty ?? 'No results.') : formatTable(rows, columns));

  if (nextPageToken) {
    message(`\nNext page: --page-token ${nextPageToken}`);
  }
}

function intoRows(
  data: Record<string, unknown> | Record<string, unknown>[],
): Record<string, unknown>[] {
  return Array.isArray(data)
    ? data
    : Object.entries(data).map(([key, value]) => ({ key, value: String(value ?? '') }));
}
