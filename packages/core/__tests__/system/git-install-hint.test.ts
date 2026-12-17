import { describe, it, expect } from 'bun:test';
import { gitInstallHint } from '@system/git-install-hint.js';

function onPathOf(...bins: string[]) {
  return (bin: string) => bins.includes(bin);
}

describe('gitInstallHint', () => {
  it('suggests Homebrew on macOS when brew is installed', () => {
    const sut = gitInstallHint({ platform: 'darwin', onPath: onPathOf('brew') });
    expect(sut).toBe('brew install git');
  });

  it('suggests the Xcode Command Line Tools on macOS without Homebrew', () => {
    const sut = gitInstallHint({ platform: 'darwin', onPath: onPathOf() });
    expect(sut).toBe('xcode-select --install');
  });

  it('suggests winget on Windows', () => {
    const sut = gitInstallHint({ platform: 'win32', onPath: onPathOf() });
    expect(sut).toContain('winget install');
  });

  it.each([
    ['apt-get', 'sudo apt-get install -y git'],
    ['dnf', 'sudo dnf install -y git'],
    ['apk', 'apk add git'],
  ])('suggests %s on Linux when it is the available package manager', (bin, expected) => {
    const sut = gitInstallHint({ platform: 'linux', onPath: onPathOf(bin) });
    expect(sut).toBe(expected);
  });

  it('suggests nothing on Linux without a known package manager', () => {
    const sut = gitInstallHint({ platform: 'linux', onPath: onPathOf() });
    expect(sut).toBeUndefined();
  });
});
