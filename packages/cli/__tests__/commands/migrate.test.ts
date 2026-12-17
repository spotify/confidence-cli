import { describe, it, expect, mock } from 'bun:test';
import { buildTestJwt, prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { createMockIntegration } from '../helpers/mock-integration.js';
import { mocked } from '@spotify-confidence/testing/mocks';

const mockIntegration = createMockIntegration({
  detectPlugin: mock().mockResolvedValue(true),
  detectMcpStatuses: mock().mockResolvedValue({
    'confidence-flags': 'connected',
    'confidence-docs': 'connected',
  }),
});

const mockHasSkills = mock().mockReturnValue(true);
const mockDetectProviders = mock().mockReturnValue([
  {
    id: 'statsig',
    name: 'Statsig',
    skillName: 'migrate-statsig',
  },
]);

const mockAuthenticate = mock().mockResolvedValue({
  accessToken: buildTestJwt({ email: 'test@example.com' }),
  region: 'EU',
});

const realCore = { ...(await import('@spotify-confidence/core')) };
mock.module('@spotify-confidence/core', () => {
  const actual = realCore;
  return {
    ...actual,
    getIntegration: () => mockIntegration,
    getIntegrations: () => [mockIntegration],
    hasSkills: () => mockHasSkills(),
    detectProviders: (...args: unknown[]) => mockDetectProviders(...args),
    authenticate: (...args: unknown[]) => mockAuthenticate(...args),
  };
});

const { captureOutput } = await import('../helpers/capture.js');
const { runCli: run } = await import('../helpers/run-command.js');

describe('migrate detect', () => {
  it('outputs detected providers as JSON', async () => {
    using output = captureOutput();

    await run(['migrate', 'detect', '--json']);

    const parsed = JSON.parse(output.stdout);
    expect(parsed.data).toEqual(
      expect.arrayContaining([expect.objectContaining({ provider: 'Statsig', id: 'statsig' })]),
    );
  });

  it('outputs detected providers as a table', async () => {
    using output = captureOutput();

    await run(['migrate', 'detect', '--output', 'table']);

    expect(output.stdout).toContain('Statsig');
    expect(output.stdout).toContain('Provider');
  });

  it('shows message when no providers are detected', async () => {
    mockDetectProviders.mockReturnValueOnce([]);
    using output = captureOutput();

    await run(['migrate', 'detect']);

    expect(output.stdout).toContain('No third-party providers detected.');
  });

  it('includes migration command in output', async () => {
    using output = captureOutput();

    await run(['migrate', 'detect', '--json']);

    const parsed = JSON.parse(output.stdout);
    expect(parsed.data).toEqual(
      expect.arrayContaining([expect.objectContaining({ command: 'confidence migrate statsig' })]),
    );
  });
});

describe('migrate <provider>', () => {
  it('launches chat session when all checks pass', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();

    await run(['migrate', 'statsig', '--ide', 'claude']);

    expect(mockIntegration.launchChat).toHaveBeenCalledWith(
      expect.objectContaining({
        userPrompt: expect.stringContaining('Statsig'),
        cwd: process.cwd(),
      }),
    );
  });

  it('includes skill name and provider id in prompt', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();

    await run(['migrate', 'statsig', '--ide', 'claude']);

    const { userPrompt } = mocked(mockIntegration.launchChat).mock.calls[0][0];
    expect(userPrompt).toContain('migrate-statsig');
    expect(userPrompt).toContain('(statsig)');
  });

  it('fails when plugin is not installed', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mockHasSkills.mockReturnValueOnce(false);

    await run(['migrate', 'statsig', '--ide', 'claude']);

    expect(output.stderr).toContain('Confidence skills not installed');
    expect(output.stderr).toContain('confidence quickstart');
    expect(mockIntegration.launchChat).not.toHaveBeenCalled();
  });

  it('fails when MCP servers are not installed', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mocked(mockIntegration.detectMcpStatuses).mockResolvedValueOnce({
      'confidence-flags': 'not-installed',
      'confidence-docs': 'not-installed',
    });

    await run(['migrate', 'statsig', '--ide', 'claude']);

    expect(output.stderr).toContain('MCP servers not installed');
    expect(output.stderr).toContain('confidence mcp install');
    expect(mockIntegration.launchChat).not.toHaveBeenCalled();
  });

  it('fails when MCP auth is expired', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mocked(mockIntegration.detectMcpStatuses).mockResolvedValueOnce({
      'confidence-flags': 'auth-expired',
      'confidence-docs': 'connected',
    });

    await run(['migrate', 'statsig', '--ide', 'claude']);

    expect(output.stderr).toContain('MCP server auth expired');
    expect(output.stderr).toContain('confidence mcp auth');
    expect(mockIntegration.launchChat).not.toHaveBeenCalled();
  });

  it('opens the browser login when no token is stored', async () => {
    using _auth = prepareAuthTokens('none');
    using _output = captureOutput();

    await run(['migrate', 'statsig', '--ide', 'claude']);

    expect(mockAuthenticate).toHaveBeenCalledWith(expect.objectContaining({ mode: 'login' }));
    expect(mockIntegration.launchChat).toHaveBeenCalled();
  });

  it('fails with an install hint when the IDE CLI is not installed', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mocked(mockIntegration.isCliInstalled).mockReturnValueOnce(false);

    await run(['migrate', 'statsig', '--ide', 'claude']);

    expect(output.stderr).toContain('"claude" command isn\'t on your PATH');
    expect(mockIntegration.launchChat).not.toHaveBeenCalled();
  });

  it('fails when the browser login fails', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    mockAuthenticate.mockRejectedValueOnce(new Error('Authentication timed out'));

    await run(['migrate', 'statsig', '--ide', 'claude']);

    expect(output.stderr.trim()).toBe('Login failed: Authentication timed out');
    expect(mockIntegration.launchChat).not.toHaveBeenCalled();
  });
});
