import { describe, it, expect, beforeEach } from 'bun:test';
import { http, HttpResponse, server } from '@spotify-confidence/testing';
import { resolveBaseUrl, apiRequest } from '@api/client.js';
import type { ApiRequestOptions } from '@api/types.js';
import { setClientInfo } from '@system/client-info.js';
import { stubEnv } from '@spotify-confidence/testing/mocks';

const TEST_BASE = 'https://test-svc.eu.confidence.dev';
const requestOptions: ApiRequestOptions = {
  token: 'test-token',
  region: 'EU',
  service: 'test-svc',
  path: '/v1/items',
};

beforeEach(() => {
  server.use(
    http.get(`${TEST_BASE}/v1/items`, (info) => {
      const url = new URL(info.request.url);
      return HttpResponse.json({
        auth: info.request.headers.get('Authorization'),
        params: Object.fromEntries(url.searchParams),
      });
    }),

    http.post(`${TEST_BASE}/v1/items`, async (info) => {
      const body = await info.request.json();
      return HttpResponse.json({ body });
    }),

    http.get(`${TEST_BASE}/v1/items/missing`, () => {
      return HttpResponse.json({ code: 404, message: 'Not Found' }, { status: 404 });
    }),

    http.get(`${TEST_BASE}/v1/items/error`, () => {
      return HttpResponse.error();
    }),
  );
});

describe('resolveBaseUrl', () => {
  it('returns an EU regional URL', () => {
    const sut = resolveBaseUrl;

    expect(sut('events', 'EU')).toBe('https://events.eu.confidence.dev');
  });

  it('returns a US regional URL', () => {
    const sut = resolveBaseUrl;

    expect(sut('events', 'US')).toBe('https://events.us.confidence.dev');
  });

  it('respects CONFIDENCE_API_BASE_URL override', () => {
    stubEnv('CONFIDENCE_API_BASE_URL', 'http://localhost:9999');

    const sut = resolveBaseUrl;

    expect(sut('events', 'EU')).toBe('http://localhost:9999');
  });
});

describe('apiRequest response safety', () => {
  it.each(['not JSON', '', '<html>private upstream error</html>'])(
    'returns a controlled failure for malformed success body %j',
    async (body) => {
      server.use(http.get(`${TEST_BASE}/v1/items`, () => new HttpResponse(body)));
      const sut = apiRequest;

      const result = await sut(requestOptions);

      expect(result).toEqual({
        ok: false,
        status: 200,
        error: { code: 200, message: 'Invalid JSON response from API.' },
      });
    },
  );

  it.each([
    { message: 'Flag foo not found' },
    { code: 'NOT_FOUND', message: 'Flag foo not found' },
  ])('keeps the server message when the code is missing or not a number: $code', async (body) => {
    server.use(http.get(`${TEST_BASE}/v1/items`, () => HttpResponse.json(body, { status: 404 })));
    const sut = apiRequest;

    const result = await sut(requestOptions);

    expect(result).toEqual({
      ok: false,
      status: 404,
      error: { code: 404, message: 'Flag foo not found' },
    });
  });

  it.each(
    [null, [], 'error', { message: {} }].map((body) => ({
      body,
    })),
  )('normalizes malformed error response $body', async ({ body }) => {
    server.use(
      http.get(`${TEST_BASE}/v1/items`, () =>
        HttpResponse.json(body, { status: 503, statusText: 'Service Unavailable' }),
      ),
    );
    const sut = apiRequest;

    const result = await sut(requestOptions);

    expect(result).toEqual({
      ok: false,
      status: 503,
      error: { code: 503, message: 'Service Unavailable' },
    });
  });

  it('does not expose non-JSON error bodies', async () => {
    server.use(
      http.get(
        `${TEST_BASE}/v1/items`,
        () => new HttpResponse('<html>upstream private details</html>', { status: 502 }),
      ),
    );
    const sut = apiRequest;

    const result = await sut(requestOptions);

    expect(result).toEqual({
      ok: false,
      status: 502,
      error: { code: 502, message: 'Bad Gateway' },
    });
  });

  it('preserves structured API errors and details', async () => {
    const error = { code: 3, message: 'Invalid input', details: [{ field: 'name' }] };
    server.use(http.get(`${TEST_BASE}/v1/items`, () => HttpResponse.json(error, { status: 400 })));
    const sut = apiRequest;

    const result = await sut(requestOptions);

    expect(result).toEqual({ ok: false, status: 400, error });
  });

  it('discards malformed error details', async () => {
    server.use(
      http.get(`${TEST_BASE}/v1/items`, () =>
        HttpResponse.json({ code: 3, message: 'Invalid input', details: 'bad' }, { status: 400 }),
      ),
    );
    const sut = apiRequest;

    const result = await sut(requestOptions);

    expect(result).toEqual({
      ok: false,
      status: 400,
      error: { code: 3, message: 'Invalid input' },
    });
  });

  it('returns a controlled failure if reading the body fails', async () => {
    server.use(
      http.get(
        `${TEST_BASE}/v1/items`,
        () =>
          new HttpResponse(
            new ReadableStream({
              start(controller) {
                controller.error(new Error('Connection closed'));
              },
            }),
          ),
      ),
    );
    const sut = apiRequest;

    const result = await sut(requestOptions);

    expect(result).toMatchObject({ ok: false, status: 0, error: { code: 0 } });
    if (!result.ok) expect(result.error.message).toContain('Network error');
  });
});

describe('apiRequest cancellation', () => {
  it('honors an already cancelled caller signal', async () => {
    const sut = apiRequest;

    const result = await sut({ ...requestOptions, signal: AbortSignal.abort() });

    expect(result).toMatchObject({ ok: false, status: 0, error: { code: 0 } });
  });

  it('cancels before headers when the caller aborts', async () => {
    const controller = new AbortController();
    server.use(
      http.get(`${TEST_BASE}/v1/items`, async ({ request }) => {
        controller.abort();
        await new Promise<void>((resolve) => {
          if (request.signal.aborted) resolve();
          else request.signal.addEventListener('abort', () => resolve(), { once: true });
        });
        return HttpResponse.json({});
      }),
    );
    const sut = apiRequest;

    const result = await sut({
      ...requestOptions,
      signal: controller.signal,
    });

    expect(result).toMatchObject({ ok: false, status: 0, error: { code: 0 } });
  });

  it('cancels body consumption when the caller aborts', async () => {
    const controller = new AbortController();
    server.use(
      http.get(
        `${TEST_BASE}/v1/items`,
        ({ request }) =>
          new HttpResponse(
            new ReadableStream({
              start(body) {
                body.enqueue(new TextEncoder().encode('{'));
                request.signal.addEventListener('abort', () => body.error(request.signal.reason), {
                  once: true,
                });
                queueMicrotask(() => controller.abort());
              },
            }),
          ),
      ),
    );
    const sut = apiRequest;

    const result = await sut({
      ...requestOptions,
      signal: controller.signal,
    });

    expect(result).toMatchObject({ ok: false, status: 0, error: { code: 0 } });
  });
});

describe('apiRequest', () => {
  it('sends an authorized GET request', async () => {
    const result = await apiRequest<{ auth: string }>({
      token: 'test-token',
      region: 'EU',
      service: 'test-svc',
      path: '/v1/items',
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.auth).toBe('Bearer test-token');
    }
  });

  it('sends query params', async () => {
    const result = await apiRequest<{ params: Record<string, string> }>({
      token: 'test-token',
      region: 'EU',
      service: 'test-svc',
      path: '/v1/items',
      params: { pageSize: '10', pageToken: 'abc' },
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.params).toEqual({ pageSize: '10', pageToken: 'abc' });
    }
  });

  it('sends a POST request with body', async () => {
    const result = await apiRequest<{ body: Record<string, unknown> }>({
      token: 'test-token',
      region: 'EU',
      service: 'test-svc',
      path: '/v1/items',
      method: 'POST',
      body: { displayName: 'Test Resource' },
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.body).toEqual({ displayName: 'Test Resource' });
    }
  });

  it('returns a typed failure on 4xx responses', async () => {
    const result = await apiRequest({
      token: 'test-token',
      region: 'EU',
      service: 'test-svc',
      path: '/v1/items/missing',
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(404);
      expect(result.error.message).toBe('Not Found');
    }
  });

  it('returns a failure on network errors', async () => {
    const result = await apiRequest({
      token: 'test-token',
      region: 'EU',
      service: 'test-svc',
      path: '/v1/items/error',
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(0);
      expect(result.error.message).toMatch(/Network error/);
    }
  });
});

describe('apiRequest User-Agent', () => {
  beforeEach(() => {
    stubEnv('CI', 'false');
    stubEnv('CONFIDENCE_TELEMETRY', 'true');
    stubEnv('CLAUDECODE', '');
    stubEnv('CURSOR_AGENT', '');
    stubEnv('GEMINI_CLI', '');
    stubEnv('CODEX_SANDBOX', '');
    stubEnv('CODEX_SANDBOX_NETWORK_DISABLED', '');
    setClientInfo({ name: 'confidence-cli', version: '9.9.9' });
    server.use(
      http.get(`${TEST_BASE}/v1/items`, (info) =>
        HttpResponse.json({ userAgent: info.request.headers.get('User-Agent') }),
      ),
    );
  });

  async function sentUserAgent(): Promise<string> {
    const result = await apiRequest<{ userAgent: string }>(requestOptions);
    if (!result.ok) throw new Error('request failed');
    return result.data.userAgent;
  }

  it('names the client, its version and the platform', async () => {
    const sut = await sentUserAgent();

    expect(sut).toBe(
      `confidence-cli/9.9.9 (${process.platform}; ${process.arch}) bun/${Bun.version} ci/false`,
    );
  });

  it('says when it runs in CI', async () => {
    stubEnv('CI', 'true');

    const sut = await sentUserAgent();

    expect(sut).toContain(' ci/true');
  });

  it.each([
    ['CLAUDECODE', '1', 'claude-code'],
    ['CURSOR_AGENT', '1', 'cursor-or-grok'],
    ['GEMINI_CLI', '1', 'gemini-cli'],
    ['CODEX_SANDBOX', 'seatbelt', 'codex'],
    ['CODEX_SANDBOX_NETWORK_DISABLED', '1', 'codex'],
  ])('names the coding agent when %s=%s', async (key, value, agent) => {
    stubEnv(key, value);

    const sut = await sentUserAgent();

    expect(sut).toMatch(new RegExp(` agent/${agent}$`, 'u'));
  });

  it.each(['0', 'false', ''])('does not name Codex when CODEX_SANDBOX=%s', async (value) => {
    stubEnv('CODEX_SANDBOX', value);

    const sut = await sentUserAgent();

    expect(sut).not.toContain('agent/');
  });

  it('leaves out CI and agent when telemetry is off', async () => {
    stubEnv('CONFIDENCE_TELEMETRY', 'false');
    stubEnv('CLAUDECODE', '1');

    const sut = await sentUserAgent();

    expect(sut).toBe(
      `confidence-cli/9.9.9 (${process.platform}; ${process.arch}) bun/${Bun.version}`,
    );
  });
});
