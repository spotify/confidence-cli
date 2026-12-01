import { docsUrl } from '@spotify-confidence/core';
import { getFullSource } from './api.js';
import { printMcpResult, withSpinner } from '@output/index.js';
import { withCrossCutting } from '@composition';

function normalizeSource(input: string): string {
  if (input.includes('://')) return input;
  return docsUrl(input.startsWith('/docs/') ? input.slice('/docs/'.length) : input);
}

export const readDocs = withCrossCutting(async function readDocs(argv, token) {
  const page = normalizeSource(argv.page as string);
  const result = await withSpinner('Fetching page...', () => getFullSource(token, page));
  printMcpResult(result, argv);
});
