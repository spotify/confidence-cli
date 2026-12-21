import { afterAll } from 'bun:test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { startMockServer } from '@spotify-confidence/testing/e2e';
import { binaryName } from '../../../cli/npm/platform.cjs';

process.env.E2E_CLI_PATH ??= resolve(
  import.meta.dir,
  '../../../cli/dist/native',
  binaryName(`${process.platform}-${process.arch}`),
);
if (!existsSync(process.env.E2E_CLI_PATH)) {
  throw new Error(
    `No CLI binary at ${process.env.E2E_CLI_PATH}: run \`bun run --filter @spotify-confidence/cli build\` first.`,
  );
}

const mockServer = await startMockServer();
afterAll(() => mockServer[Symbol.dispose]());
Object.assign(process.env, mockServer.envVars);
