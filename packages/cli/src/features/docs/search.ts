import { DOCS_MCP_URL } from '@spotify-confidence/shared-kernel';
import { publicMcpCallTool, type CallToolResult } from '@spotify-confidence/core';
import { extractFlags, print, withSpinner } from '@output/index.js';
import { validateRange } from '@utils/index.js';

type SearchResult = { title: string; url: string; snippet: string };

// The docs site's search tool returns at most 10 sections and has no limit parameter.
const MAX_LIMIT = 10;

/** Reads one result block: "Title: …\nLink: …\nPage: …\nContent: …". */
function readResult(text: string): SearchResult | undefined {
  const field = (name: string) => new RegExp(`^${name}: (.*)$`, 'mu').exec(text)?.[1].trim();
  const title = field('Title');
  const url = field('Link');
  if (title === undefined || url === undefined) return undefined;
  const content = text.slice(text.indexOf('Content:') + 'Content:'.length);
  const snippet =
    content
      .split('\n')
      .map((line) => line.trim())
      .find((line) => line !== '' && !line.startsWith('#')) ?? '';
  return { title, url, snippet: snippet.slice(0, 160) };
}

function readResults(result: CallToolResult): SearchResult[] {
  const texts = result.content.flatMap((block) => (block.type === 'text' ? [block.text] : []));
  if (result.isError) throw new Error(`Docs search failed: ${texts.join('\n')}`);
  return texts.map(readResult).filter((r): r is SearchResult => r !== undefined);
}

export async function searchDocs(argv: Record<string, unknown>): Promise<void> {
  const query = String(argv.query).trim();
  if (query === '') throw new Error('Search for at least one word.');
  validateRange(argv.limit, '--limit', 1, MAX_LIMIT);
  const result = await withSpinner('Searching docs...', () =>
    publicMcpCallTool(DOCS_MCP_URL, 'search_confidence_documentation', { query }),
  );
  print<SearchResult>({
    data: readResults(result).slice(0, argv.limit as number),
    columns: [
      { key: 'title', header: 'Title' },
      { key: 'url', header: 'URL' },
    ],
    flags: extractFlags(argv),
    empty: 'No docs match that search.',
  });
}
