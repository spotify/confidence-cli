import { canOpenBrowser } from '@system/browser.js';

const noDockerenv = () => false;

describe('canOpenBrowser', () => {
  it('is true on a local macOS session', () => {
    const sut = canOpenBrowser({ env: {}, platform: 'darwin', exists: noDockerenv });
    expect(sut).toBe(true);
  });

  it('is true on Linux with a display', () => {
    const sut = canOpenBrowser({ env: { DISPLAY: ':0' }, platform: 'linux', exists: noDockerenv });
    expect(sut).toBe(true);
  });

  it('is true in WSL, which opens the Windows browser', () => {
    const sut = canOpenBrowser({
      env: { WSL_DISTRO_NAME: 'Ubuntu' },
      platform: 'linux',
      exists: noDockerenv,
    });
    expect(sut).toBe(true);
  });

  it.each([
    ['over SSH', { SSH_CONNECTION: '1.2.3.4 22 5.6.7.8 22' }],
    ['in GitHub Codespaces', { CODESPACES: 'true' }],
    ['in a VS Code dev container', { REMOTE_CONTAINERS: 'true' }],
  ])('is false %s', (_, env) => {
    const sut = canOpenBrowser({ env, platform: 'darwin', exists: noDockerenv });
    expect(sut).toBe(false);
  });

  it('is false when BROWSER=none', () => {
    const sut = canOpenBrowser({
      env: { BROWSER: 'none' },
      platform: 'darwin',
      exists: noDockerenv,
    });
    expect(sut).toBe(false);
  });

  it('is false on Linux without a display', () => {
    const sut = canOpenBrowser({ env: {}, platform: 'linux', exists: noDockerenv });
    expect(sut).toBe(false);
  });

  it('is false in a Docker container', () => {
    const sut = canOpenBrowser({
      env: {},
      platform: 'darwin',
      exists: (path) => path === '/.dockerenv',
    });
    expect(sut).toBe(false);
  });
});
