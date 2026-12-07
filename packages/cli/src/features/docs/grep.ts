import { extractFlags, print, withSpinner } from '@output/index.js';
import { validateRange } from '@utils/index.js';
import { fetchAllPages } from './static.js';

const MAX_LIMIT = 10_000;

type GrepMatch = { title: string; url: string; line: string };

function pattern(source: string): RegExp {
  try {
    return new RegExp(source, 'iu');
  } catch {
    throw new Error(`Invalid pattern "${source}".`);
  }
}

export async function grepDocs(argv: Record<string, unknown>): Promise<void> {
  const regex = pattern(String(argv.pattern));
  validateRange(argv.limit, '--limit', 1, MAX_LIMIT);
  const pages = await withSpinner('Searching docs...', fetchAllPages);
  const matches: GrepMatch[] = pages.flatMap(({ title, url, body }) =>
    body
      .split('\n')
      .filter((line) => regex.test(line))
      .map((line) => ({ title, url, line: line.trim() })),
  );
  print<GrepMatch>({
    data: matches.slice(0, argv.limit as number),
    columns: [
      { key: 'url', header: 'Page' },
      { key: 'line', header: 'Line' },
    ],
    flags: extractFlags(argv),
    empty: 'No matches.',
  });
}
