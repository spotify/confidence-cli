import { describe, it, expect, afterEach, mock } from 'bun:test';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createProjectDir } from '@spotify-confidence/testing/scaffold';
import { stubPathCommands } from '@spotify-confidence/testing/scaffold';
import { stubEnv } from '@spotify-confidence/testing/mocks';

const execFile = mock().mockResolvedValue({ stdout: '' });
const spawn = mock((_cmd: string, _args: string[]) => ({
  stdout: new ReadableStream(),
  stderr: new ReadableStream(),
  exited: new Promise<number>(() => {}),
  kill: mock(),
}));

mock.module('@exec/exec.js', () => ({
  execFile: (cmd: string, args: string[]) => execFile(cmd, args) as Promise<{ stdout: string }>,
  spawn: (cmd: string, args: string[]) => spawn(cmd, args),
}));

const { prepare } = await import('@integrations/grok/prepare.js');
const { updatePlugin } = await import('@integrations/grok/plugins.js');
const { runOnboarding } = await import('@integrations/grok/onboarding.js');
const { streamJsonTextLines } = await import('@integrations/stream-json.js');

afterEach(() => {
  execFile.mockClear();
  spawn.mockClear();
});

describe('grok prepare', () => {
  it('finds the login in a GROK_HOME that moved the config directory', async () => {
    using _path = stubPathCommands('grok');
    using home = createProjectDir('empty');
    stubEnv('GROK_HOME', home.path);
    stubEnv('XAI_API_KEY', '');
    writeFileSync(join(home.path, 'auth.json'), '{}');

    await expect(prepare()).resolves.toBeUndefined();
  });

  it('asks the user to log in when there is no login', async () => {
    using _path = stubPathCommands('grok');
    using home = createProjectDir('empty');
    stubEnv('GROK_HOME', home.path);
    stubEnv('XAI_API_KEY', '');

    await expect(prepare()).rejects.toThrow('grok login');
  });
});

describe('grok updatePlugin', () => {
  it('refreshes the marketplace first, since `plugin update` installs from the last fetch', async () => {
    const marketplaces = [
      {
        name: 'confidence-ai-plugins',
        source: { url: 'https://github.com/spotify/confidence-ai-plugins.git' },
      },
    ];
    execFile.mockImplementation((_cmd: string, args: string[]) =>
      Promise.resolve({ stdout: args.includes('list') ? JSON.stringify(marketplaces) : '' }),
    );

    await updatePlugin('/p');

    const calls = execFile.mock.calls.map(([, args]) => (args as string[]).join(' '));
    expect(calls.filter((call) => !call.endsWith('list --json'))).toEqual([
      'plugin marketplace update confidence-ai-plugins',
      'plugin update confidence',
    ]);
  });
});

const callbacks = () => ({
  onStatus: mock(),
  onStdout: mock(),
  onStderr: mock(),
  onComplete: mock(),
  onError: mock(),
});

describe('grok runOnboarding', () => {
  it('passes the prompt in a file, not on the command line', () => {
    using project = createProjectDir('empty');
    const prompt = 'Set up "flags" for 100% of users & report back';

    runOnboarding({ prompt, projectDir: project.path }, callbacks());

    const args = (spawn.mock.calls[0] as unknown as [string, string[]])[1];
    const path = args[args.indexOf('--prompt-file') + 1];
    expect(readFileSync(join(project.path, path), 'utf-8')).toBe(prompt);
    expect(args.join(' ')).not.toContain(prompt);
  });

  it('pre-approves edits, Confidence MCP tools and package installs instead of every tool', () => {
    using project = createProjectDir('empty');
    runOnboarding({ prompt: 'p', projectDir: project.path }, callbacks());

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

describe('grok stream-json output', () => {
  it('yields the agent text from a grok 1.0.97 transcript, skipping thinking and tool events', () => {
    const transcript = readFileSync(
      join(import.meta.dirname, 'fixtures/grok-stream-json.jsonl'),
      'utf-8',
    );

    const sut = transcript.split('\n').flatMap(streamJsonTextLines);

    expect(sut).toEqual([
      'STATUS: checking',
      "I'll reply now.",
      'pong',
      'STATUS: checking',
      "I'll reply now.pong",
    ]);
  });
});
