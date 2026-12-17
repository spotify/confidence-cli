import { describe, it, expect, beforeEach, afterEach, mock } from 'bun:test';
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

/** Makes the process look like the compiled binary at `path` until disposed. */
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

    it('detects modern npx via npm_command=exec', () => {
      stubEnv('npm_config_user_agent', 'npm/10.8.2 node/v22.7.0 darwin arm64');
      stubEnv('npm_command', 'exec');

      expect(detectPackageManager()).toBe('npx');
    });

    it('detects pnpm dlx via npm_execpath', () => {
      stubEnv('npm_execpath', '/home/user/.local/share/pnpm/dlx/confidence');
      process.argv = [process.argv[0], '/home/user/.local/share/pnpm/store/confidence'];

      expect(detectPackageManager()).toBe('npx');
    });

    it('detects yarn dlx via npm_execpath', () => {
      stubEnv('npm_execpath', '/home/user/.config/yarn/dlx/confidence');
      process.argv = [process.argv[0], '/home/user/.config/yarn/global/confidence'];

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

    it('detects npm from script path', () => {
      process.argv = [process.argv[0], '/usr/local/lib/node_modules/npm/bin/confidence'];

      expect(detectPackageManager()).toBe('npm');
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

    it('detects pnpm when the binary was installed with pnpm', () => {
      using _ = runningAsBinaryAt(
        '/home/user/.local/share/pnpm/global/5/node_modules/@spotify-confidence/cli/bin/confidence.exe',
      );

      expect(detectPackageManager()).toBe('pnpm');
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
