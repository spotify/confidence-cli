import { describe, it, expect } from 'bun:test';
import { delimiter, join } from 'node:path';
import { isOnPath, resolveBin } from '@exec/resolve-bin.js';

describe('resolveBin', () => {
  it('returns the command unchanged on Unix even when a .js shim exists', () => {
    const sut = resolveBin('claude', ['--version'], {
      platform: 'darwin',
      pathEnv: '/mock/bin',
      exists: () => true,
    });

    expect(sut).toEqual({ command: 'claude', args: ['--version'] });
  });

  it('runs a PATH .js shim with bun on Windows', () => {
    const binDir = '/mock/bin';
    const jsPath = join(binDir, 'claude.js');

    const sut = resolveBin('claude', ['--version'], {
      platform: 'win32',
      pathEnv: binDir,
      execPath: '/bun/bun.exe',
      standalone: false,
      exists: (path) => path === jsPath,
    });

    expect(sut).toEqual({ command: '/bun/bun.exe', args: [jsPath, '--version'] });
  });

  it('runs a PATH .js shim with the compiled CLI acting as bun on Windows', () => {
    const binDir = '/mock/bin';
    const jsPath = join(binDir, 'claude.js');

    const sut = resolveBin('claude', ['--version'], {
      platform: 'win32',
      pathEnv: binDir,
      execPath: '/confidence/confidence.exe',
      standalone: true,
      exists: (path) => path === jsPath,
    });

    expect(sut).toEqual({
      command: '/confidence/confidence.exe',
      args: [jsPath, '--version'],
      env: { BUN_BE_BUN: '1' },
    });
  });

  it('returns command unchanged on Windows when no .js shim exists', () => {
    const sut = resolveBin('claude', ['--version'], {
      platform: 'win32',
      pathEnv: join('/Windows', 'System32'),
      exists: () => false,
    });

    expect(sut).toEqual({ command: 'claude', args: ['--version'] });
  });
});

describe('isOnPath', () => {
  it('finds a command in any PATH directory', () => {
    const sut = isOnPath('cursor', {
      platform: 'darwin',
      pathEnv: ['/a', '/b'].join(delimiter),
      exists: (path) => path === join('/b', 'cursor'),
    });

    expect(sut).toBe(true);
  });

  it('reports a command missing from every PATH directory', () => {
    const sut = isOnPath('cursor', { platform: 'darwin', pathEnv: '/a', exists: () => false });

    expect(sut).toBe(false);
  });

  it('finds Windows executables by extension', () => {
    const sut = isOnPath('codex', {
      platform: 'win32',
      pathEnv: '/win/bin',
      exists: (path) => path === join('/win/bin', 'codex.cmd'),
    });

    expect(sut).toBe(true);
  });
});
