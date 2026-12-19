import { describe, it, expect } from 'bun:test';
import { stubPathCommands } from '@spotify-confidence/testing/scaffold';
import { runAllChecks } from '@system/system-check.js';

const checkedTools = async (framework: string | null) =>
  (await runAllChecks({ framework })).map((check) => check.name);

describe('runAllChecks', () => {
  it.each(['react', 'nextjs', 'node', 'typescript', 'javascript'])(
    'checks for Node.js in a %s project, whose SDK installs with npm',
    async (framework) => {
      using _path = stubPathCommands('node', 'git');

      expect(await checkedTools(framework)).toEqual(['Node.js', 'Git']);
    },
  );

  it.each(['go', 'python', 'java', 'kotlin', 'swift'])(
    "doesn't require Node.js in a %s project",
    async (framework) => {
      using _path = stubPathCommands('git');

      expect(await checkedTools(framework)).toEqual(['Git']);
    },
  );

  it.each([null, 'unrecognized'])(
    'reports missing Node.js for unknown framework %s',
    async (framework) => {
      using _path = stubPathCommands();

      const sut = await runAllChecks({ framework });

      expect(sut).toContainEqual({ name: 'Node.js', found: false });
    },
  );
});
