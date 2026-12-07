import { server } from './server.js';
import { resetMcpTools } from './handlers/mcp.js';
import { resetRest } from './handlers/rest.js';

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
  resetRest();
});
afterAll(() => server.close());
