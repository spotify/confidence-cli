import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CONFIG_DIR_ENV } from '@spotify-confidence/shared-kernel';
import { server } from './server.js';
import { resetMcpTools } from './handlers/mcp.js';
import { resetRest } from './handlers/rest.js';
import { resetResolver } from './handlers/resolver.js';

const ALLOWED_HOSTS: string[] = [];

// Tests never read or write the developer's ~/.config/confidence; scaffolds may point elsewhere.
const isolatedConfigDir = mkdtempSync(join(tmpdir(), 'confidence-test-config-'));
process.env[CONFIG_DIR_ENV] = isolatedConfigDir;
// Device sign-ins in tests never open a real browser.
process.env.BROWSER = 'none';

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
  resetResolver();
});
afterAll(() => {
  server.close();
  rmSync(isolatedConfigDir, { recursive: true, force: true });
});
