import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { isWindows } from '@spotify-confidence/shared-kernel';
import { stubPathCommands } from '@spotify-confidence/testing/scaffold';
import { isOnPath } from '#exec/on-path.js';

describe('isOnPath', () => {
  it('finds a command on PATH', () => {
    using _path = stubPathCommands('cursor');

    expect(isOnPath('cursor')).toBe(true);
  });

  it('reports a command missing from PATH', () => {
    using _path = stubPathCommands();

    expect(isOnPath('cursor')).toBe(false);
  });

  it('searches every PATH directory', () => {
    const empty = mkdtempSync(join(tmpdir(), 'confidence-empty-'));
    using _path = stubPathCommands('cursor');
    vi.stubEnv('PATH', [empty, process.env.PATH].join(delimiter));

    expect(isOnPath('cursor')).toBe(true);
    rmSync(empty, { recursive: true });
  });

  it.skipIf(!isWindows)('finds Windows executables by extension', () => {
    using _path = stubPathCommands();
    writeFileSync(join(process.env.PATH!, 'codex.cmd'), '@echo off\r\n');

    expect(isOnPath('codex')).toBe(true);
  });
});
