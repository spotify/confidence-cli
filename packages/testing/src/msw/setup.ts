import { afterAll, afterEach, beforeAll, vi } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CONFIG_DIR_ENV } from '@spotify-confidence/shared-kernel';
import { server } from './server.js';
import { resetMcpTools } from './handlers/mcp.js';
import { resetRest } from './handlers/rest.js';
import { resetResolver } from './handlers/resolver.js';
import { restoreEnv } from '../mocks/index.js';

const ALLOWED_HOSTS: string[] = [];

// Tests never read or write the developer's ~/.config/confidence; scaffolds may point elsewhere.
const isolatedConfigDir = mkdtempSync(join(tmpdir(), 'confidence-test-config-'));
process.env[CONFIG_DIR_ENV] = isolatedConfigDir;
// Device sign-ins in tests never open a real browser.
process.env.BROWSER = 'none';
// Inherited FORCE_COLOR injects ANSI escapes into Ink's lastFrame() and breaks text assertions.
process.env.FORCE_COLOR = '0';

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
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  restoreEnv();
  // Tests share one global per file (bun.com/docs/test/runtime-behavior): a failure exit code set by
  // one test must not leak into the next one's assertions, or into bun test's own exit status.
  process.exitCode = 0;
  server.resetHandlers();
  resetMcpTools();
  resetRest();
  resetResolver();
});
afterAll(() => {
  server.close();
  rmSync(isolatedConfigDir, { recursive: true, force: true });
});
