import { extractFlags, print, withSpinner } from '@output/index.js';
import { fetchAllPages } from './static.js';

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
  const limit = Number(argv.limit);
  const pages = await withSpinner('Searching docs...', fetchAllPages);
  const matches: GrepMatch[] = pages.flatMap(({ title, url, body }) =>
    body
      .split('\n')
      .filter((line) => regex.test(line))
      .map((line) => ({ title, url, line: line.trim() })),
  );
  print<GrepMatch>({
    data: matches.slice(0, limit),
    columns: [
      { key: 'url', header: 'Page' },
      { key: 'line', header: 'Line' },
    ],
    flags: extractFlags(argv),
    empty: 'No matches.',
  });
}
