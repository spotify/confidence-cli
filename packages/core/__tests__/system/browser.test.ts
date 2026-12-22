import { EventEmitter } from 'node:events';
import { existsSync } from 'node:fs';
import { canOpenBrowser, openBrowser } from '@system/browser.js';
import { spawn } from '@exec/exec.js';

vi.mock('node:fs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:fs')>()),
  existsSync: vi.fn(),
}));

vi.mock('@exec/exec.js', () => ({
  spawn: vi.fn(),
}));

const ENV_KEYS = [
  'BROWSER',
  'SSH_CONNECTION',
  'SSH_TTY',
  'CODESPACES',
  'REMOTE_CONTAINERS',
  'DISPLAY',
  'WAYLAND_DISPLAY',
  'WSL_DISTRO_NAME',
];

function arrange(platform: NodeJS.Platform, env: Record<string, string> = {}, docker = false) {
  for (const key of ENV_KEYS) vi.stubEnv(key, env[key]);
  vi.spyOn(process, 'platform', 'get').mockReturnValue(platform);
  vi.mocked(existsSync).mockImplementation((path) => docker && path === '/.dockerenv');
}

describe('canOpenBrowser', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('is true on a local macOS session', () => {
    arrange('darwin');
    expect(canOpenBrowser()).toBe(true);
  });

  it('is true on Linux with a display', () => {
    arrange('linux', { DISPLAY: ':0' });
    expect(canOpenBrowser()).toBe(true);
  });

  it('is true in WSL, which opens the Windows browser', () => {
    arrange('linux', { WSL_DISTRO_NAME: 'Ubuntu' });
    expect(canOpenBrowser()).toBe(true);
  });

  it.each([
    ['over SSH', { SSH_CONNECTION: '1.2.3.4 22 5.6.7.8 22' }],
    ['in GitHub Codespaces', { CODESPACES: 'true' }],
    ['in a VS Code dev container', { REMOTE_CONTAINERS: 'true' }],
    ['when BROWSER=none', { BROWSER: 'none' }],
  ])('is false %s', (_, env) => {
    arrange('darwin', env);
    expect(canOpenBrowser()).toBe(false);
  });

  it('is false on Linux without a display', () => {
    arrange('linux');
    expect(canOpenBrowser()).toBe(false);
  });

  it('is false in a Docker container', () => {
    arrange('darwin', {}, true);
    expect(canOpenBrowser()).toBe(false);
  });
});

describe('openBrowser', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('spawns detached with ignored stdio and unrefs so the process can exit', () => {
    vi.spyOn(process, 'platform', 'get').mockReturnValue('linux');
    const child = Object.assign(new EventEmitter(), { unref: vi.fn() });
    vi.mocked(spawn).mockReturnValue(child as never);

    openBrowser('https://example.test/device');

    expect(spawn).toHaveBeenCalledWith('xdg-open', ['https://example.test/device'], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
    expect(child.unref).toHaveBeenCalledTimes(1);
    expect(() => child.emit('error', new Error('ENOENT'))).not.toThrow();
  });
});
