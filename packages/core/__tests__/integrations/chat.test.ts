import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, it, expect, spyOn } from 'bun:test';

import { createProjectDir, stubPathCommands } from '@spotify-confidence/testing/scaffold';

import { getIntegration, getIntegrations } from '@integrations/registry.js';

function captureLaunches() {
  const commands: string[][] = [];
  const spawn = spyOn(Bun, 'spawn').mockImplementation(((cmd: string[]) => {
    commands.push(cmd);
    return { exited: Promise.resolve(0) };
  }) as unknown as typeof Bun.spawn);
  return { commands, [Symbol.dispose]: () => spawn.mockRestore() };
}

function readPrompt(cwd: string, args: string[]) {
  const path = /^Read (\S+) and follow the instructions in it\.$/.exec(
    args.find((arg) => arg.startsWith('Read ')) ?? '',
  )?.[1];
  if (!path) throw new Error('Missing prompt reference');
  return readFileSync(join(cwd, path), 'utf8');
}

it('keeps earlier GUI handoffs readable without replacing project files', async () => {
  // Arrange
  using project = createProjectDir('empty');
  using launches = captureLaunches();
  const dir = join(project.path, '.confidence');
  mkdirSync(dir);
  writeFileSync(join(dir, '.gitignore'), 'local\n');
  writeFileSync(join(dir, 'agent-prompt.md'), 'mine');
  const sut = getIntegration('cursor');

  // Act
  sut.launchChat({ cwd: project.path, userPrompt: 'first' });
  await Promise.resolve();
  sut.launchChat({ cwd: project.path, userPrompt: 'second' });

  // Assert
  expect(readPrompt(project.path, launches.commands[0])).toBe('first');
  expect(readPrompt(project.path, launches.commands[1])).toBe('second');
  expect(readFileSync(join(dir, '.gitignore'), 'utf8')).toBe('local\n');
  expect(readFileSync(join(dir, 'agent-prompt.md'), 'utf8')).toBe('mine');
});

it('reports a prompt preparation failure instead of launching chat', () => {
  using project = createProjectDir('empty');
  writeFileSync(join(project.path, '.confidence'), 'occupied');
  using launches = captureLaunches();
  const stderr = spyOn(process.stderr, 'write').mockReturnValue(true);

  getIntegration('claude').launchChat({ cwd: project.path, systemPrompt: 'rules' });

  expect(stderr).toHaveBeenCalledWith(
    expect.stringContaining("Couldn't start claude: Could not prepare prompt"),
  );
  expect(process.exitCode).toBe(1);
  expect(launches.commands).toHaveLength(0);
});

describe.each(getIntegrations().map((i) => [i.name, i] as const))('%s', (_name, integration) => {
  it('is not installed when its CLI is missing from PATH', () => {
    using _path = stubPathCommands();

    expect(integration.isCliInstalled()).toBe(false);
  });

  it('is installed when its CLI is on PATH', () => {
    using _path = stubPathCommands(integration.cliCommand);

    expect(integration.isCliInstalled()).toBe(true);
  });

  it('reports a missing CLI when launching chat instead of crashing', () => {
    using _path = stubPathCommands();
    using project = createProjectDir('empty');
    const stderr = spyOn(process.stderr, 'write').mockReturnValue(true);

    integration.launchChat({ cwd: project.path });

    expect(stderr).toHaveBeenCalledWith(
      expect.stringContaining(`"${integration.cliCommand}" command isn't on your PATH`),
    );
    expect(process.exitCode).toBe(1);
  });

  it('hands the agent its prompt in a file, with only cmd.exe-safe arguments', () => {
    using project = createProjectDir('empty');
    using launches = captureLaunches();
    const userPrompt = 'Set up "flags" for 100% of users & report back';

    integration.launchChat({ userPrompt, systemPrompt: 'Be brief.', cwd: project.path });

    const [cmd] = launches.commands;
    const prompt = readPrompt(project.path, cmd);
    expect(prompt).toContain(userPrompt);
    const system = cmd.indexOf('--append-system-prompt-file');
    expect(
      system < 0 ? prompt : readFileSync(join(project.path, cmd[system + 1]), 'utf8'),
    ).toContain('Be brief.');
    expect(cmd.slice(1).join(' ')).not.toMatch(/["%&|<>^\r\n]/);
  });
});
