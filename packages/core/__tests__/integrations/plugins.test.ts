import { describe, it, expect, beforeEach, afterEach, mock } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { http, HttpResponse } from 'msw';
import { server } from '@spotify-confidence/testing';
import { createConfigDir } from '@spotify-confidence/testing/scaffold';
import { createMockIntegration } from './mock-integration.js';
import { mocked } from '@spotify-confidence/testing/mocks';

const mockIntegration = createMockIntegration();

mock.module('@integrations/registry.js', () => ({
  getIntegration: () => mockIntegration,
  getIntegrations: () => [mockIntegration],
}));

const { SKILLS_RAW_BASE_URL } = await import('@spotify-confidence/shared-kernel');
const { installPlugin, uninstallPlugin, updatePlugin } =
  await import('@integrations/skills/plugin.js');
const { SKILL_NAMES } = await import('@integrations/skills/const.js');

let config: ReturnType<typeof createConfigDir>;

beforeEach(() => {
  config = createConfigDir();
});

afterEach(() => {
  config[Symbol.dispose]();
});

function skillFile(name: string = SKILL_NAMES[0]) {
  return join(config.path, 'skills', name, 'SKILL.md');
}

function skillsDownloadFails() {
  server.use(http.get(`${SKILLS_RAW_BASE_URL}/:skill/SKILL.md`, () => HttpResponse.error()));
}

describe('installPlugin', () => {
  it('installs through the IDE CLI and downloads skills to the shared directory', async () => {
    await installPlugin('claude', '/project');

    expect(mockIntegration.installPlugin).toHaveBeenCalledWith('/project', undefined);
    expect(existsSync(skillFile())).toBe(true);
  });

  it('succeeds via download when CLI install fails', async () => {
    mocked(mockIntegration.installPlugin).mockRejectedValueOnce(new Error('network error'));

    await installPlugin('claude', '/project');

    expect(existsSync(skillFile())).toBe(true);
  });

  it('throws when both CLI install and download fail', async () => {
    mocked(mockIntegration.installPlugin).mockRejectedValueOnce(new Error('cli failed'));
    skillsDownloadFails();

    await expect(installPlugin('claude', '/project')).rejects.toThrow('cli failed');
  });
});

describe('uninstallPlugin', () => {
  it('calls CLI uninstall and removes skills when no other IDE has plugin', async () => {
    await installPlugin('claude', '/project');
    mocked(mockIntegration.detectPlugin).mockResolvedValueOnce(true);
    mocked(mockIntegration.detectPlugin).mockResolvedValueOnce(false);

    await uninstallPlugin('claude', '/project');

    expect(mockIntegration.uninstallPlugin).toHaveBeenCalledWith('/project', undefined);
    expect(existsSync(skillFile())).toBe(false);
  });

  it('preserves skills when another IDE still has the plugin', async () => {
    await installPlugin('claude', '/project');
    mocked(mockIntegration.detectPlugin).mockResolvedValueOnce(true);
    mocked(mockIntegration.detectPlugin).mockResolvedValueOnce(true);

    await uninstallPlugin('claude', '/project');

    expect(mockIntegration.uninstallPlugin).toHaveBeenCalled();
    expect(existsSync(skillFile())).toBe(true);
  });

  it('reports a failed IDE CLI uninstall after removing the skills', async () => {
    // Arrange
    await installPlugin('claude', '/project');
    mocked(mockIntegration.detectPlugin).mockResolvedValueOnce(true);
    mocked(mockIntegration.detectPlugin).mockResolvedValueOnce(false);
    mocked(mockIntegration.uninstallPlugin).mockRejectedValueOnce(new Error('cli failed'));

    // Act
    const result = uninstallPlugin('claude', '/project');

    // Assert
    await expect(result).rejects.toThrow('cli failed');
    expect(existsSync(skillFile())).toBe(false);
  });

  it('removes skills when CLI plugin is not detected and no other IDE has it', async () => {
    await installPlugin('claude', '/project');

    await uninstallPlugin('claude', '/project');

    expect(mockIntegration.uninstallPlugin).not.toHaveBeenCalled();
    expect(existsSync(skillFile())).toBe(false);
  });
});

describe('updatePlugin', () => {
  it('updates through the IDE CLI and re-downloads existing skills', async () => {
    // Arrange
    await installPlugin('claude', '/project');
    server.use(
      http.get(`${SKILLS_RAW_BASE_URL}/:skill/SKILL.md`, () => HttpResponse.text('updated')),
    );

    // Act
    await updatePlugin('claude', '/project');

    // Assert
    expect(mockIntegration.updatePlugin).toHaveBeenCalledWith('/project', undefined);
    expect(readFileSync(skillFile(), 'utf-8')).toBe('updated');
  });

  it('succeeds via download when CLI update fails', async () => {
    mocked(mockIntegration.updatePlugin).mockRejectedValueOnce(new Error('network error'));

    await updatePlugin('claude', '/project');

    expect(existsSync(skillFile())).toBe(true);
  });

  it('throws when both CLI update and download fail', async () => {
    mocked(mockIntegration.updatePlugin).mockRejectedValueOnce(new Error('cli failed'));
    skillsDownloadFails();

    await expect(updatePlugin('claude', '/project')).rejects.toThrow('cli failed');
  });
});

describe('when the IDE cannot install plugins through its CLI', () => {
  beforeEach(() => {
    mockIntegration.supportsPluginCli = false;
  });

  afterEach(() => {
    mockIntegration.supportsPluginCli = true;
  });

  it('installs skills locally', async () => {
    await installPlugin('cursor', '/project');
    expect(existsSync(skillFile())).toBe(true);
  });

  it('fails when the skills download fails, even if the CLI step succeeded', async () => {
    skillsDownloadFails();
    await expect(installPlugin('cursor', '/project')).rejects.toThrow();
  });

  it('installs the other skills and reports the one that could not be downloaded', async () => {
    const [failing] = SKILL_NAMES;
    server.use(http.get(`${SKILLS_RAW_BASE_URL}/${failing}/SKILL.md`, () => HttpResponse.error()));

    const sut = await installPlugin('cursor', '/project');

    expect(sut.missingSkills).toEqual([failing]);
    expect(existsSync(skillFile(SKILL_NAMES[1]))).toBe(true);
  });

  it('undoes the IDE preparation on uninstall even without plugin CLI support', async () => {
    await uninstallPlugin('cursor', '/project');

    expect(mockIntegration.uninstallPlugin).toHaveBeenCalled();
  });

  it('updates skills locally without calling the IDE CLI', async () => {
    await updatePlugin('cursor', '/project');

    expect(mockIntegration.updatePlugin).not.toHaveBeenCalled();
    expect(existsSync(skillFile())).toBe(true);
  });
});
