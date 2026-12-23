import { stubPathCommands } from '@spotify-confidence/testing/scaffold';
import { runAllChecks } from '#system/system-check.js';

describe('runAllChecks', () => {
  it('checks for Node.js when it is needed', async () => {
    using _path = stubPathCommands('node', 'git');

    const sut = await runAllChecks({ node: true });

    expect(sut.map((check) => [check.name, check.found])).toEqual([
      ['Node.js', true],
      ['Git', true],
    ]);
  });

  it('reports missing tools', async () => {
    using _path = stubPathCommands();

    const sut = await runAllChecks({ node: true });

    expect(sut).toMatchObject([
      { name: 'Node.js', found: false },
      { name: 'Git', found: false, optional: true },
    ]);
  });

  it("doesn't ask for Node.js when it isn't needed", async () => {
    using _path = stubPathCommands('git');

    const sut = await runAllChecks({ node: false });

    expect(sut.map((check) => check.name)).toEqual(['Git']);
  });
});
