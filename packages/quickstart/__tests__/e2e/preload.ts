// Preloaded by bunfig.e2e.toml before the e2e files run: one mock server and one set of
// mock IDE binaries for the whole run, and the compiled CLI binary the tests drive.
import { afterAll } from 'bun:test';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createMockBinDir, startMockServer } from '@spotify-confidence/testing/e2e';

const mockServer = await startMockServer();
const tempBase = mkdtempSync(join(tmpdir(), 'e2e-setup-'));

Object.assign(process.env, mockServer.envVars);
process.env.E2E_MOCK_BIN_DIR = createMockBinDir(tempBase);
// The binary `bun run test:e2e` compiles; CI passes the one it built once for every shard.
process.env.E2E_CLI_PATH ??= resolve(import.meta.dir, '../../../cli/dist/native/confidence');
if (!existsSync(process.env.E2E_CLI_PATH)) {
  throw new Error(
    `No CLI binary at ${process.env.E2E_CLI_PATH}: run \`bun run --filter @spotify-confidence/cli build\` first.`,
  );
}

afterAll(() => {
  mockServer[Symbol.dispose]();
  rmSync(tempBase, { recursive: true, force: true });
});
