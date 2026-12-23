import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  server,
  registryReturns as registryReturnsHandler,
  registryFails as registryFailsHandler,
} from '@spotify-confidence/testing';
import { createProjectDir } from '@spotify-confidence/testing/scaffold';

import { captureOutput } from '../helpers/capture.js';
import { runCli as run } from '../helpers/run-command.js';

const mockExecFile = vi.fn<(...args: unknown[]) => Promise<{ stdout: string; stderr: string }>>();

vi.mock('@spotify-confidence/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@spotify-confidence/core')>();
  return { ...actual, execFile: (...args: unknown[]) => mockExecFile(...args) };
});

vi.mock('@meta', () => ({
  APP_NAME: 'confidence',
  CLI_VERSION: '1.0.0',
}));

const INSTALL_PATHS = {
  npm: '/usr/local/lib/node_modules/@spotify-confidence/cli/bin/cli.js',
  yarn: '/home/user/.config/yarn/global/node_modules/@spotify-confidence/cli/bin/cli.js',
} as const;

let savedArgv: string[];

beforeEach(() => {
  savedArgv = process.argv;
  mockExecFile.mockReset();
  vi.stubEnv('npm_config_user_agent', '');
  vi.stubEnv('npm_command', '');
  vi.stubEnv('npm_execpath', '');
  installedWith('npm');
});

afterEach(() => {
  process.argv = savedArgv;
  process.exitCode = undefined;
  vi.unstubAllEnvs();
});

function installedWith(pm: keyof typeof INSTALL_PATHS) {
  installedAt(INSTALL_PATHS[pm]);
}

function installedAt(path: string) {
  process.argv = [process.argv[0], path];
}

function registryReturns(version: string) {
  server.use(registryReturnsHandler(version));
}

function registryFails() {
  server.use(registryFailsHandler());
}

describe('which install is updated', () => {
  it.each([
    ['pnpm', '/home/user/.local/share/pnpm/global/5/confidence', 'pnpm add -g'],
    ['pnpm on Windows', 'C:\\Users\\user\\AppData\\Local\\pnpm\\confidence', 'pnpm add -g'],
    ['yarn', INSTALL_PATHS.yarn, 'yarn global add'],
    ['bun', '/home/user/.bun/bin/confidence', 'bun install -g'],
    ['an unknown location', '/usr/local/bin/confidence', 'npm install -g'],
  ])('uses the package manager that installed it: %s', async (_name, path, command) => {
    using output = captureOutput();
    registryReturns('2.0.0');
    installedAt(path);
    mockExecFile.mockResolvedValue({ stdout: '1.22.19\n', stderr: '' });

    await run(['update', '--dry-run']);

    expect(JSON.parse(output.stdout).command).toBe(`${command} @spotify-confidence/cli@2.0.0`);
  });

  it('follows a link in a shared bin folder to the package manager that owns it', async () => {
    // Arrange
    using output = captureOutput();
    using project = createProjectDir('empty');
    registryReturns('2.0.0');
    const target = join(project.path, 'pnpm', 'cli.js');
    mkdirSync(dirname(target));
    writeFileSync(target, '');
    const link = join(project.path, 'confidence');
    symlinkSync(target, link);
    installedAt(link);

    // Act
    await run(['update', '--dry-run']);

    // Assert
    expect(JSON.parse(output.stdout).command).toMatch(/^pnpm add -g/);
  });

  it.each([
    ['npx', { npm_command: 'exec' }],
    ['older npx', { npm_config_user_agent: 'npx/10.8.2 npm/10.8.2 node/v22.7.0' }],
    ['pnpm dlx', { npm_execpath: '/home/user/.local/share/pnpm/dlx/confidence' }],
  ])('leaves a temporary install alone: %s', async (_name, env) => {
    using output = captureOutput();
    registryReturns('2.0.0');
    installedAt('/home/user/.local/share/pnpm/store/confidence');
    for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);

    await run(['update']);

    expect(output.stdout).toContain('npx @spotify-confidence/cli@latest');
    expect(mockExecFile).not.toHaveBeenCalled();
  });
});

describe('--dry-run', () => {
  it('prints payload and skips the update when a newer version is available', async () => {
    using output = captureOutput();
    registryReturns('2.0.0');

    await run(['update', '--dry-run']);

    const parsed = JSON.parse(output.stdout);
    expect(parsed.action).toBe('update');
    expect(parsed.from).toBe('1.0.0');
    expect(parsed.to).toBe('2.0.0');
    expect(mockExecFile).not.toHaveBeenCalled();
  });
});

describe('update', () => {
  it('reports up to date when versions match', async () => {
    using output = captureOutput();
    registryReturns('1.0.0');

    await run(['update']);

    expect(output.stderr + output.stdout).toContain('Already up to date (v1.0.0)');
  });

  it('updates the npm install it runs from, whichever npm is on PATH', async () => {
    using output = captureOutput();
    registryReturns('2.0.0');
    mockExecFile.mockResolvedValueOnce({ stdout: '', stderr: '' });
    mockExecFile.mockResolvedValueOnce({ stdout: '2.0.0\n', stderr: '' });

    await run(['update']);

    expect(mockExecFile).toHaveBeenCalledWith('npm', [
      'install',
      '-g',
      '@spotify-confidence/cli@2.0.0',
      '--prefix',
      '/usr/local',
    ]);
    expect(output.stderr).toContain('Updated @spotify-confidence/cli v1.0.0 → v2.0.0');
  });

  it('fails when the package manager updated another install', async () => {
    using output = captureOutput();
    registryReturns('2.0.0');
    mockExecFile.mockResolvedValueOnce({ stdout: '', stderr: '' });
    mockExecFile.mockResolvedValueOnce({ stdout: '1.0.0\n', stderr: '' });

    await run(['update']);

    expect(output.stderr).toContain(`this copy is v1.0.0, not v2.0.0: ${INSTALL_PATHS.npm}`);
    expect(output.stderr).not.toContain('Updated @spotify-confidence/cli');
    expect(process.exitCode).toBe(1);
  });

  it('does not claim success when the updated copy cannot be run', async () => {
    using output = captureOutput();
    registryReturns('2.0.0');
    mockExecFile.mockResolvedValueOnce({ stdout: '', stderr: '' });
    mockExecFile.mockRejectedValueOnce(new Error('ENOENT'));

    await run(['update']);

    expect(output.stderr).toContain('Run `confidence --version` to check it');
    expect(output.stderr).not.toContain('Updated @spotify-confidence/cli');
  });

  it('reports a friendly error when the registry is unreachable', async () => {
    using output = captureOutput();
    registryFails();

    await run(['update']);

    expect(output.stderr).toContain('npm registry');
  });

  it('advises Yarn Berry users to reinstall with npm', async () => {
    using output = captureOutput();
    registryReturns('2.0.0');
    installedWith('yarn');
    mockExecFile.mockResolvedValueOnce({ stdout: '4.1.0\n', stderr: '' });

    await run(['update']);

    expect(output.stdout).toContain('Yarn Berry');
    expect(output.stdout).toContain('npm install -g');
    expect(mockExecFile).toHaveBeenCalledTimes(1);
  });

  it('reports permission errors with a link to npm docs', async () => {
    using output = captureOutput();
    registryReturns('2.0.0');
    mockExecFile.mockRejectedValueOnce(new Error('EACCES: permission denied'));

    await run(['update']);

    expect(output.stderr).toContain('Permission denied');
    expect(output.stderr).toContain('docs.npmjs.com');
  });
});
