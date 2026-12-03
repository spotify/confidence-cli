import { CONFIDENCE_DOCS_URL } from '@spotify-confidence/core';

const DOCS_HOST = new URL(CONFIDENCE_DOCS_URL).host;
const FULL_TEXT_URL = `${CONFIDENCE_DOCS_URL}/llms-full.txt`;
const TIMEOUT_MS = 30_000;

export type DocsPage = { title: string; url: string; body: string };

async function fetchText(url: string, missing: string): Promise<string> {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  // The docs site answers 400, not 404, for a page that does not exist.
  if (response.status === 400 || response.status === 404) throw new Error(missing);
  if (!response.ok) throw new Error(`Docs request to ${url} failed with ${response.status}.`);
  return response.text();
}

/** All docs pages, from the site's llms-full.txt, where each page starts with "# Title" and "Source: URL". */
export async function fetchAllPages(): Promise<DocsPage[]> {
  const text = await fetchText(FULL_TEXT_URL, `The docs index at ${FULL_TEXT_URL} is unavailable.`);
  const header = /^# (.+)\nSource: (\S+)\n/gmu;
  const starts = [...text.matchAll(header)];
  return starts.map((match, i) => ({
    title: match[1].trim(),
    url: match[2],
    body: text.slice(match.index + match[0].length, starts[i + 1]?.index ?? text.length).trim(),
  }));
}

/** The Markdown URL of a docs page given as a path ("capabilities/flags/define-rules", "/docs/capabilities/flags/define-rules") or a docs URL. */
export function markdownUrl(page: string): string {
  const url = page.includes('://')
    ? new URL(page)
    : new URL(`${CONFIDENCE_DOCS_URL}/${page.replace(/^\/+/u, '').replace(/^docs\//u, '')}`);
  if (url.host !== DOCS_HOST) throw new Error(`Only ${DOCS_HOST} pages can be read.`);
  const path = url.pathname.replace(/\/+$/u, '').replace(/\.md$/u, '');
  return `${url.origin}${path}.md`;
}

export async function fetchPage(page: string): Promise<{ url: string; content: string }> {
  const url = markdownUrl(page);
  return {
    url,
    content: await fetchText(
      url,
      `No docs page at ${url}. Find pages with "confidence docs search".`,
    ),
  };
}
