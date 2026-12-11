import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createProjectDir, isolateHome } from '@spotify-confidence/testing/scaffold';
import { detectMcpStatuses } from '@integrations/codex/mcp/index.js';

const OLD_ENTRY =
  '[mcp_servers.confidence-flags]\nurl = "https://mcp.confidence.dev/mcp/flags"\nhttp_headers = { "Authorization" = "Bearer old" }\n';

describe('codex detectMcpStatuses', () => {
  it.each(['global', 'project'] as const)(
    'reports an entry with a token in the %s config as needing an update',
    async (scope) => {
      // Arrange
      using project = createProjectDir('empty');
      using _home = isolateHome(project.path);
      const dir = scope === 'global' ? project.path : join(project.path, 'repo');
      mkdirSync(join(dir, '.codex'), { recursive: true });
      writeFileSync(join(dir, '.codex', 'config.toml'), OLD_ENTRY);

      // Act
      const sut = await detectMcpStatuses(join(project.path, 'repo'));

      // Assert
      expect(sut['confidence-flags']).toBe('needs-update');
    },
  );
});
