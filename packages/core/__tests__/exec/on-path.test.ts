import { describe, it, expect } from 'bun:test';
import { delimiter, join } from 'node:path';
import { isOnPath } from '@exec/on-path.js';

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
