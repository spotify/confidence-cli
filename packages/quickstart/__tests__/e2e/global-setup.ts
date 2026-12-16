import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import {
  startMockServer,
  type MockServer,
  createMockBinDir,
} from '@spotify-confidence/testing/e2e';

let mockServer: MockServer;
let tempBase: string;

export async function setup() {
  mockServer = await startMockServer();

  tempBase = mkdtempSync(join(tmpdir(), 'e2e-setup-'));
  const mockBinDir = createMockBinDir(tempBase);

  Object.assign(process.env, mockServer.envVars);
  process.env.E2E_MOCK_BIN_DIR = mockBinDir;
  // The compiled binary `bun run test:e2e` builds; CI passes one it built once for every shard.
  process.env.E2E_CLI_PATH ??= resolve(import.meta.dirname, '../../../cli/dist/native/confidence');
  if (!existsSync(process.env.E2E_CLI_PATH)) {
    throw new Error(
      `No CLI binary at ${process.env.E2E_CLI_PATH}: run \`bun run --filter @spotify-confidence/cli build\` first.`,
    );
  }
}

export async function teardown() {
  mockServer[Symbol.dispose]();
  rmSync(tempBase, { recursive: true, force: true });
}
