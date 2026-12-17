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
    authenticate: (...args: unknown[]) => mockAuthenticate(...args),
  };
});

const { captureOutput } = await import('../helpers/capture.js');
const { runCli: run } = await import('../helpers/run-command.js');

describe('warehouse setup', () => {
  it('launches chat session with correct skill for bigquery', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();

    await run(['warehouse', 'setup', '--warehouse-type', 'bigquery', '--ide', 'claude']);

    expect(mockIntegration.launchChat).toHaveBeenCalledWith(
      expect.objectContaining({
        userPrompt: expect.stringContaining('setup-warehouse-bigquery'),
        cwd: process.cwd(),
      }),
    );
  });

  it('launches chat session with correct skill for snowflake', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();

    await run(['warehouse', 'setup', '--warehouse-type', 'snowflake', '--ide', 'claude']);

    expect(mockIntegration.launchChat).toHaveBeenCalledWith(
      expect.objectContaining({
        userPrompt: expect.stringContaining('setup-warehouse-snowflake'),
      }),
    );
  });

  it('fails when plugin is not installed', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mockHasSkills.mockReturnValueOnce(false);

    await run(['warehouse', 'setup', '--warehouse-type', 'bigquery', '--ide', 'claude']);

    expect(output.stderr).toContain('Confidence skills not installed');
    expect(mockIntegration.launchChat).not.toHaveBeenCalled();
  });

  it('fails when MCP servers are not installed', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mocked(mockIntegration.detectMcpStatuses).mockResolvedValueOnce({
      'confidence-flags': 'not-installed',
      'confidence-docs': 'not-installed',
    });

    await run(['warehouse', 'setup', '--warehouse-type', 'bigquery', '--ide', 'claude']);

    expect(output.stderr).toContain('MCP servers not installed');
    expect(mockIntegration.launchChat).not.toHaveBeenCalled();
  });

  it('fails when MCP auth is expired', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mocked(mockIntegration.detectMcpStatuses).mockResolvedValueOnce({
      'confidence-flags': 'auth-expired',
      'confidence-docs': 'connected',
    });

    await run(['warehouse', 'setup', '--warehouse-type', 'bigquery', '--ide', 'claude']);

    expect(output.stderr).toContain('MCP server auth expired');
    expect(mockIntegration.launchChat).not.toHaveBeenCalled();
  });

  it('fails when the browser login fails', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    mockAuthenticate.mockRejectedValueOnce(new Error('Authentication timed out'));

    await run(['warehouse', 'setup', '--warehouse-type', 'bigquery', '--ide', 'claude']);

    expect(output.stderr).toContain('Login failed: Authentication timed out');
    expect(mockIntegration.launchChat).not.toHaveBeenCalled();
  });
});
