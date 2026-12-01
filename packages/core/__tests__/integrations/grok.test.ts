import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createProjectDir } from '@spotify-confidence/testing/scaffold';
import { stubPathCommands } from '@spotify-confidence/testing/scaffold';
import { prepare } from '@integrations/grok/prepare.js';
import { updatePlugin } from '@integrations/grok/plugins.js';
import { runOnboarding } from '@integrations/grok/onboarding.js';

const execFile = vi.fn().mockResolvedValue({ stdout: '' });
const spawn = vi.fn((_cmd: string, _args: string[]) =>
  Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough() }),
);

vi.mock('@exec/exec.js', () => ({
  execFile: (cmd: string, args: string[]) => execFile(cmd, args) as Promise<{ stdout: string }>,
  spawn: (cmd: string, args: string[]) => spawn(cmd, args),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  execFile.mockClear();
  spawn.mockClear();
});

describe('grok prepare', () => {
  it('finds the login in a GROK_HOME that moved the config directory', async () => {
    using _path = stubPathCommands('grok');
    using home = createProjectDir('empty');
    vi.stubEnv('GROK_HOME', home.path);
    vi.stubEnv('XAI_API_KEY', '');
    writeFileSync(join(home.path, 'auth.json'), '{}');

    await expect(prepare()).resolves.toBeUndefined();
  });

  it('asks the user to log in when there is no login', async () => {
    using _path = stubPathCommands('grok');
    using home = createProjectDir('empty');
    vi.stubEnv('GROK_HOME', home.path);
    vi.stubEnv('XAI_API_KEY', '');

    await expect(prepare()).rejects.toThrow('grok login');
  });
});

describe('grok updatePlugin', () => {
  it('refreshes the marketplace before updating the plugin', async () => {
    await updatePlugin('/p');

    expect(execFile.mock.calls.map(([, args]) => (args as string[]).slice(0, 3).join(' '))).toEqual(
      ['plugin marketplace update', 'plugin update confidence'],
    );
  });
});

describe('grok runOnboarding', () => {
  it('pre-approves only edits, Confidence MCP tools and SDK installs', () => {
    runOnboarding(
      { prompt: 'p', projectDir: '/p' },
      {
        onStatus: vi.fn(),
        onStdout: vi.fn(),
        onStderr: vi.fn(),
        onComplete: vi.fn(),
        onError: vi.fn(),
      },
    );

    const args = (spawn.mock.calls[0] as unknown as [string, string[]])[1];
    expect(args).not.toContain('--always-approve');
    expect(args).toEqual(expect.arrayContaining(['--permission-mode', 'dontAsk']));
    expect(args).toEqual(
      expect.arrayContaining([
        '--allow',
        'MCPTool(confidence-flags__*)',
        '--allow',
        'Bash(npm install*)',
      ]),
    );
  });
});
