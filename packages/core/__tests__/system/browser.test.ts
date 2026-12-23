import * as fs from 'node:fs';
import * as exec from '#exec/exec.js';
import { canOpenBrowser, openBrowser } from '#system/browser.js';

// process.platform is a plain data property in Bun, so it is swapped and put back.
const realPlatform = Object.getOwnPropertyDescriptor(process, 'platform')!;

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
  Object.defineProperty(process, 'platform', { ...realPlatform, value: platform });
  vi.spyOn(fs, 'existsSync').mockImplementation((path) => docker && path === '/.dockerenv');
}

describe('canOpenBrowser', () => {
  afterEach(() => {
    Object.defineProperty(process, 'platform', realPlatform);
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
  it('opens nothing when BROWSER=none', () => {
    vi.stubEnv('BROWSER', 'none');
    const spawn = vi.spyOn(exec, 'spawn').mockImplementation(() => ({ unref() {} }) as never);

    openBrowser('https://example.test/device');

    expect(spawn).not.toHaveBeenCalled();
  });

  it('ignores a missing browser launcher', () => {
    vi.stubEnv('BROWSER', undefined);
    vi.spyOn(exec, 'spawn').mockImplementation(() => {
      throw Object.assign(new Error('not found'), { code: 'ENOENT' });
    });

    const sut = () => openBrowser('https://example.test/device');

    expect(sut).not.toThrow();
  });
});
