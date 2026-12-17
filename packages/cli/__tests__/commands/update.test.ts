import { describe, it, expect, beforeEach, afterEach, mock } from 'bun:test';
import {
  server,
  registryReturns as registryReturnsHandler,
  registryFails as registryFailsHandler,
} from '@spotify-confidence/testing';

import { stubEnv } from '@spotify-confidence/testing/mocks';

const mockExecFile = mock<(...args: unknown[]) => Promise<{ stdout: string; stderr: string }>>();

let standalone = false;
const realCore = { ...(await import('@spotify-confidence/core')) };
mock.module('@spotify-confidence/core', () => ({
  ...realCore,
  execFile: (...args: unknown[]) => mockExecFile(...args),
  isStandaloneBinary: () => standalone,
}));

mock.module('@meta', () => ({
  APP_NAME: 'confidence',
  CLI_VERSION: '1.0.0',
}));

const { captureOutput } = await import('../helpers/capture.js');
const { runCli: run } = await import('../helpers/run-command.js');

const INSTALL_PATHS = {
  npm: '/usr/local/lib/node_modules/@spotify-confidence/cli/bin/cli.js',
  yarn: '/home/user/.config/yarn/global/node_modules/@spotify-confidence/cli/bin/cli.js',
} as const;

let savedArgv: string[];

beforeEach(() => {
  savedArgv = process.argv;
  stubEnv('npm_config_user_agent', '');
  stubEnv('npm_command', '');
  stubEnv('npm_execpath', '');
  installedWith('npm');
});

afterEach(() => {
  process.argv = savedArgv;
});

function installedWith(pm: keyof typeof INSTALL_PATHS) {
  process.argv = [process.argv[0], INSTALL_PATHS[pm]];
}

function runViaNpx() {
  stubEnv('npm_command', 'exec');
}

/** Makes the process look like the Bun-compiled binary installed by install.sh, until disposed. */
function runningAsDownloadedBinary(): Disposable {
  const savedExecPath = process.execPath;
  standalone = true;
  process.execPath = '/home/user/.local/bin/confidence';
  return {
    [Symbol.dispose]() {
      standalone = false;
      process.execPath = savedExecPath;
    },
  };
}

function registryReturns(version: string) {
  server.use(registryReturnsHandler(version));
}

function registryFails() {
  server.use(registryFailsHandler());
}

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

  it('runs the install command for the detected package manager', async () => {
    using _output = captureOutput();
    registryReturns('2.0.0');
    mockExecFile.mockResolvedValueOnce({ stdout: '', stderr: '' });

    await run(['update']);

    expect(mockExecFile).toHaveBeenCalledWith('npm', [
      'install',
      '-g',
      '@spotify-confidence/cli@latest',
    ]);
  });

  it('advises npx users to run the latest version manually', async () => {
    using output = captureOutput();
    registryReturns('2.0.0');
    runViaNpx();

    await run(['update']);

    expect(output.stdout).toContain('npx');
    expect(output.stdout).toContain('@latest');
    expect(mockExecFile).not.toHaveBeenCalled();
  });

  it('points downloaded-binary users to the install script', async () => {
    using output = captureOutput();
    registryReturns('2.0.0');
    using _ = runningAsDownloadedBinary();

    await run(['update']);

    expect(output.stdout).toContain('install.sh');
    expect(mockExecFile).not.toHaveBeenCalled();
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

  it('runs yarn global add for Yarn Classic', async () => {
    using _output = captureOutput();
    registryReturns('2.0.0');
    installedWith('yarn');
    mockExecFile.mockResolvedValueOnce({ stdout: '1.22.19\n', stderr: '' });
    mockExecFile.mockResolvedValueOnce({ stdout: '', stderr: '' });

    await run(['update']);

    expect(mockExecFile).toHaveBeenCalledWith('yarn', [
      'global',
      'add',
      '@spotify-confidence/cli@latest',
    ]);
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
