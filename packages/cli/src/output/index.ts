export { resolveFormat, type OutputFormat } from './detect.js';
export { formatJson } from './json.js';
export type { Column } from './table.js';
export {
  print,
  printMcpResult,
  parseMcpJson,
  isJsonOutput,
  message,
  error,
  warn,
  hint,
  markFailed,
  markFailedWithError,
  extractFlags,
  type FormatFlags,
} from './print.js';
export { confirmOrForce, withSpinner } from './interaction.js';
