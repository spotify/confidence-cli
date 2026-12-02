import { server } from './server.js';
import { resetMcpTools } from './handlers/mcp.js';
import { resetMetrics } from './handlers/metrics.js';

const ALLOWED_HOSTS: string[] = [];

beforeAll(() =>
  server.listen({
    onUnhandledRequest(request) {
      const url = new URL(request.url);

      if (ALLOWED_HOSTS.includes(url.hostname)) return;

      throw new Error(
        `[MSW] Unhandled ${request.method} ${url.href}. Add a handler or allowlist the host.`,
      );
    },
  }),
);

afterEach(() => {
  server.resetHandlers();
  resetMcpTools();
  resetMetrics();
});
afterAll(() => server.close());
