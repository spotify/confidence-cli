import { describe, it, expect } from 'bun:test';
import {
  http,
  HttpResponse,
  mcpToolCalls,
  mcpToolReturns,
  server,
} from '@spotify-confidence/testing';
import { prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { captureOutput } from '../helpers/capture.js';
import { runCli as sut } from '../helpers/run-command.js';

const DOCS = 'https://confidence.spotify.com/docs';

const FULL_TEXT = `# Confidence Documentation

# Feature Flags
Source: ${DOCS}/flags

Feature flags let you decouple deploy from release.
Add a targeting rule to choose who sees a variant.

# Targeting Rules
Source: ${DOCS}/flags/targeting

A targeting rule matches users. Targeting rule order matters.

# Events
Source: ${DOCS}/events

Send events from your app.
`;

function serveDocs(pages: Record<string, string> = {}): string[] {
  const requested: string[] = [];
  server.use(
    http.get(`${DOCS}/*`, ({ request }) => {
      requested.push(request.url);
      if (request.url === `${DOCS}/llms-full.txt`) return HttpResponse.text(FULL_TEXT);
      const page = pages[request.url];
      return page === undefined
        ? new HttpResponse('Bad Request', { status: 400 })
        : HttpResponse.text(page);
    }),
  );
  return requested;
}

function searchResult(title: string, path: string, content: string) {
  return {
    type: 'text' as const,
    text: `Title: ${title}\nLink: ${DOCS}/${path}\nPage: docs/${path}\nContent: ## ${title}\n\n${content}`,
  };
}

describe('docs search', () => {
  it('lists the docs site search results with a snippet', async () => {
    // Arrange
    using output = captureOutput();
    mcpToolReturns({
      content: [
        searchResult(
          'Audience Targeting',
          'segments/audience',
          'The audience is the set of users.',
        ),
        searchResult('Targeting Rules', 'flags/targeting', 'A targeting rule matches users.'),
      ],
    });

    // Act
    await sut(['docs', 'search', 'segmnt targetng', '--json']);

    // Assert
    expect(mcpToolCalls()).toEqual([
      {
        server: 'docs-site',
        name: 'search_confidence_documentation',
        arguments: { query: 'segmnt targetng' },
      },
    ]);
    expect(JSON.parse(output.stdout).data[0]).toEqual({
      title: 'Audience Targeting',
      url: `${DOCS}/segments/audience`,
      snippet: 'The audience is the set of users.',
    });
  });

  it('caps the results at --limit', async () => {
    using output = captureOutput();
    mcpToolReturns({ content: [searchResult('A', 'a', 'x'), searchResult('B', 'b', 'y')] });

    await sut(['docs', 'search', 'flags', '--limit', '1', '--json']);

    expect(JSON.parse(output.stdout).data).toHaveLength(1);
  });

  it('rejects a --limit above what the docs search returns', async () => {
    using output = captureOutput();

    await sut(['docs', 'search', 'flags', '--limit', '11']);

    expect(output.stderr).toContain('--limit must be between 1 and 10');
    expect(mcpToolCalls()).toHaveLength(0);
  });

  it('reports a failed search', async () => {
    using output = captureOutput();
    mcpToolReturns({ content: [{ type: 'text', text: 'Search is down' }], isError: true });

    await sut(['docs', 'search', 'flags']);

    expect(output.stderr).toContain('Docs search failed: Search is down');
    expect(process.exitCode).toBe(1);
  });
});

describe('docs grep', () => {
  it('says the index is unavailable instead of pointing at search', async () => {
    using output = captureOutput();
    server.use(http.get(`${DOCS}/llms-full.txt`, () => new HttpResponse(null, { status: 400 })));

    await sut(['docs', 'grep', 'flag']);

    expect(output.stderr).toContain('The docs index');
    expect(output.stderr).not.toContain('docs search');
  });

  it('rejects a --limit that is not a positive integer', async () => {
    using output = captureOutput();
    const requested = serveDocs();

    await sut(['docs', 'grep', 'flag', '--limit', '0']);

    expect(output.stderr).toContain('--limit must be between 1 and');
    expect(requested).toHaveLength(0);
  });

  it('prints each matching line with its page, ignoring case', async () => {
    using output = captureOutput();
    serveDocs();

    await sut(['docs', 'grep', 'DECOUPLE', '--json']);

    expect(JSON.parse(output.stdout).data).toEqual([
      {
        title: 'Feature Flags',
        url: `${DOCS}/flags`,
        line: 'Feature flags let you decouple deploy from release.',
      },
    ]);
  });

  it('rejects an invalid pattern before fetching', async () => {
    using output = captureOutput();
    const requested = serveDocs();

    await sut(['docs', 'grep', '(']);

    expect(output.stderr).toContain('Invalid pattern "("');
    expect(requested).toHaveLength(0);
  });
});

describe('docs read', () => {
  it.each(['flags/targeting', '/docs/flags/targeting', `${DOCS}/flags/targeting/`])(
    'prints the Markdown page for %j',
    async (page) => {
      using output = captureOutput();
      serveDocs({ [`${DOCS}/flags/targeting.md`]: '# Targeting Rules\n\nBody.' });

      await sut(['docs', 'read', page, '--output', 'table']);

      expect(output.stdout).toContain('# Targeting Rules');
    },
  );

  it('says when the page does not exist', async () => {
    using output = captureOutput();
    serveDocs();

    await sut(['docs', 'read', 'nope']);

    expect(output.stderr).toContain(`No docs page at ${DOCS}/nope.md`);
    expect(process.exitCode).toBe(1);
  });

  it('refuses pages on other hosts', async () => {
    using output = captureOutput();
    const requested = serveDocs();

    await sut(['docs', 'read', 'https://example.com/docs/x']);

    expect(output.stderr).toContain('Only confidence.spotify.com pages can be read.');
    expect(requested).toHaveLength(0);
  });
});

describe('without login', () => {
  it('reads docs when not logged in', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    serveDocs();

    await sut(['docs', 'grep', 'events', '--json']);

    expect(JSON.parse(output.stdout).data).toHaveLength(1);
  });

  it('searches docs when not logged in', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    mcpToolReturns({ content: [searchResult('Events', 'events', 'Send events.')] });

    await sut(['docs', 'search', 'events', '--json']);

    expect(JSON.parse(output.stdout).data).toHaveLength(1);
  });
});
