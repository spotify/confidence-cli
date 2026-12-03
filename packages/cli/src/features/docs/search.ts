import { extractFlags, print, withSpinner } from '@output/index.js';
import { fetchAllPages, type DocsPage } from './static.js';

type SearchResult = { title: string; url: string; score: number; snippet: string };

const TITLE_WEIGHT = 10;

function terms(query: string): string[] {
  return [
    ...new Set(
      query
        .toLowerCase()
        .split(/\W+/u)
        .filter((term) => term.length > 1),
    ),
  ];
}

function count(text: string, term: string): number {
  return text.split(term).length - 1;
}

function rank(page: DocsPage, queryTerms: string[]): SearchResult | undefined {
  const title = page.title.toLowerCase();
  const body = page.body.toLowerCase();
  const matched = queryTerms.filter((term) => title.includes(term) || body.includes(term));
  if (matched.length < queryTerms.length) return undefined;
  const score = matched.reduce(
    (total, term) => total + TITLE_WEIGHT * count(title, term) + Math.min(count(body, term), 20),
    0,
  );
  const snippet =
    page.body.split('\n').find((line) => queryTerms.some((t) => line.toLowerCase().includes(t))) ??
    '';
  return { title: page.title, url: page.url, score, snippet: snippet.trim().slice(0, 160) };
}

export async function searchDocs(argv: Record<string, unknown>): Promise<void> {
  const queryTerms = terms(String(argv.query));
  if (queryTerms.length === 0) throw new Error('Search for at least one word.');
  const pages = await withSpinner('Searching docs...', fetchAllPages);
  const results = pages
    .map((page) => rank(page, queryTerms))
    .filter((result): result is SearchResult => result !== undefined)
    .sort((a, b) => b.score - a.score)
    .slice(0, Number(argv.limit));
  print<SearchResult>({
    data: results,
    columns: [
      { key: 'title', header: 'Title' },
      { key: 'url', header: 'URL' },
    ],
    flags: extractFlags(argv),
    empty: 'No pages match all of those words.',
  });
}
