import { describe, it, expect, beforeEach, afterEach, mock } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stubEnv } from '@spotify-confidence/testing/mocks';

let standalone = false;
const realCore = { ...(await import('@spotify-confidence/core')) };
mock.module('@spotify-confidence/core', () => ({
  ...realCore,
  isStandaloneBinary: () => standalone,
}));

const { detectPackageManager } = await import('@features/update/detect-pm.js');

let savedArgv: string[];

beforeEach(() => {
  savedArgv = process.argv;
  stubEnv('npm_config_user_agent', undefined);
  stubEnv('npm_command', undefined);
  stubEnv('npm_execpath', undefined);
});

afterEach(() => {
  process.argv = savedArgv;
});

function runningAsBinaryAt(path: string): Disposable {
  const savedExecPath = process.execPath;
  standalone = true;
  process.execPath = path;
  process.argv = [path, '/$bunfs/root/confidence'];
  return {
    [Symbol.dispose]() {
      standalone = false;
      process.execPath = savedExecPath;
    },
  };
}

describe('detectPackageManager', () => {
  describe('ephemeral runners', () => {
    it('detects legacy npx via user agent', () => {
      stubEnv('npm_config_user_agent', 'npx/10.8.2 npm/10.8.2 node/v22.7.0');

      expect(detectPackageManager()).toBe('npx');
    });

    it('detects dlx via npm_execpath', () => {
      stubEnv('npm_execpath', '/home/user/.local/share/pnpm/dlx/confidence');

      expect(detectPackageManager()).toBe('npx');
    });

    it('prioritises npx over install-path detection', () => {
      stubEnv('npm_command', 'exec');
      process.argv = [process.argv[0], '/home/user/.local/share/pnpm/store/confidence'];

      expect(detectPackageManager()).toBe('npx');
    });
  });

  describe('install path detection', () => {
    it('detects pnpm from script path', () => {
      process.argv = [process.argv[0], '/home/user/.local/share/pnpm/store/confidence'];

      expect(detectPackageManager()).toBe('pnpm');
    });

    it('detects pnpm from Windows script path', () => {
      process.argv = [process.argv[0], 'C:\\Users\\user\\AppData\\pnpm\\confidence'];

      expect(detectPackageManager()).toBe('pnpm');
    });

    it('detects yarn from script path', () => {
      process.argv = [process.argv[0], '/home/user/.config/yarn/global/confidence'];

      expect(detectPackageManager()).toBe('yarn');
    });

    it('detects bun from script path', () => {
      process.argv = [process.argv[0], '/home/user/.bun/bin/confidence'];

      expect(detectPackageManager()).toBe('bun');
    });

    it('ignores user agent when install path is available', () => {
      stubEnv('npm_config_user_agent', 'pnpm/9.1.0 npm/? node/v22.7.0');
      process.argv = [process.argv[0], '/usr/local/lib/node_modules/npm/bin/confidence'];

      expect(detectPackageManager()).toBe('npm');
    });
  });

  describe('compiled binary', () => {
    it('detects a downloaded binary outside node_modules', () => {
      using _ = runningAsBinaryAt('/home/user/.local/bin/confidence');

      expect(detectPackageManager()).toBe('binary');
    });

    it('detects npm when the binary was installed from npm', () => {
      using _ = runningAsBinaryAt(
        '/usr/local/lib/node_modules/@spotify-confidence/cli/bin/confidence.exe',
      );

      expect(detectPackageManager()).toBe('npm');
    });

    it.each([
      '/custom/global/5/node_modules/.pnpm/@spotify-confidence+cli@1/node_modules/@spotify-confidence/cli/bin/confidence',
      'C:\\Users\\user\\AppData\\Local\\PNPM\\global\\5\\node_modules\\@spotify-confidence\\cli\\bin\\confidence.exe',
    ])('detects global pnpm at %s', (path) => {
      using _ = runningAsBinaryAt(path);
      expect(detectPackageManager()).toBe('pnpm');
    });

    it('recognizes Yarn Classic on Windows', () => {
      using _ = runningAsBinaryAt(
        'C:\\Users\\user\\AppData\\Local\\Yarn\\Data\\global\\node_modules\\@spotify-confidence\\cli\\bin\\confidence.exe',
      );
      expect(detectPackageManager()).toBe('yarn');
    });

    it.each([
      'C:\\npm-cache\\_npx\\abc\\node_modules\\@spotify-confidence\\cli\\bin\\confidence.exe',
      '/home/user/.cache/pnpm/dlx/abc/node_modules/.pnpm/cli/bin/confidence',
      '/tmp/bunx-501-confidence@latest/node_modules/@spotify-confidence/cli/bin/confidence',
      '/tmp/xfs-abc/dlx-123/node_modules/@spotify-confidence/cli/bin/confidence',
    ])('recognizes an ephemeral install without runner environment variables at %s', (path) => {
      using _ = runningAsBinaryAt(path);
      expect(detectPackageManager()).toBe('npx');
    });

    it('detects npm when invoked through a symlink pointing into node_modules', () => {
      const root = mkdtempSync(join(tmpdir(), 'confidence-pm-symlink-'));
      try {
        const targetDir = join(root, 'lib', 'node_modules', '@spotify-confidence', 'cli', 'bin');
        mkdirSync(targetDir, { recursive: true });
        const target = join(targetDir, 'confidence.exe');
        writeFileSync(target, '');
        const link = join(root, 'confidence');
        symlinkSync(target, link);

        using _ = runningAsBinaryAt(link);

        expect(detectPackageManager()).toBe('npm');
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    });

    it('detects a downloaded binary from a Windows path', () => {
      using _ = runningAsBinaryAt('C:\\Users\\user\\.confidence\\bin\\confidence.exe');

      expect(detectPackageManager()).toBe('binary');
    });
  });

  describe('fallback', () => {
    it('defaults to npm when no signals match', () => {
      process.argv = [process.argv[0], '/usr/local/bin/confidence'];

      expect(detectPackageManager()).toBe('npm');
    });
  });
});
