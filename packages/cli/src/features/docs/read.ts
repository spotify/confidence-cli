import { extractFlags, isJsonOutput, message, print, withSpinner } from '@output/index.js';
import { fetchPage } from './static.js';

export async function readDocs(argv: Record<string, unknown>): Promise<void> {
  const page = await withSpinner('Fetching page...', () => fetchPage(String(argv.page)));
  const flags = extractFlags(argv);
  if (isJsonOutput(flags)) print({ data: page, json: page, flags });
  else message(page.content);
}
