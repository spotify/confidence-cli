import { realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createProjectDir, isolateHome } from '@spotify-confidence/testing/scaffold';
import { detectMcpStatuses } from '@integrations/claude/mcp/index.js';

describe('claude detectMcpStatuses', () => {
  it('reports servers as not installed when ~/.claude.json is half-written', async () => {
    using project = createProjectDir('empty');
    using _home = isolateHome(project.path);
    writeFileSync(join(project.path, '.claude.json'), '{ "projects": {');

    const sut = await detectMcpStatuses(project.path);

    expect(Object.values(sut).every((s) => s === 'not-installed')).toBe(true);
  });

  it('reports servers as not installed when the project dir does not exist', async () => {
    using project = createProjectDir('empty');
    using _home = isolateHome(project.path);
    writeFileSync(join(project.path, '.claude.json'), '{ "projects": {} }');

    const sut = await detectMcpStatuses(join(project.path, 'missing'));

    expect(Object.values(sut).every((s) => s === 'not-installed')).toBe(true);
  });

  it.each([
    [{}, 'installed'],
    [{ Authorization: 'Bearer old' }, 'needs-update'],
  ])('reports an entry with headers %j as %s', async (headers, expected) => {
    using project = createProjectDir('empty');
    using _home = isolateHome(project.path);
    writeFileSync(
      join(project.path, '.claude.json'),
      JSON.stringify({
        projects: {
          [realpathSync(project.path)]: { mcpServers: { 'confidence-flags': { headers } } },
        },
      }),
    );

    const sut = await detectMcpStatuses(project.path);

    expect(sut['confidence-flags']).toBe(expected);
  });
});
