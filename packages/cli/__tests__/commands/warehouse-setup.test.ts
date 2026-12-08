import { buildTestJwt, prepareAuthTokens, fakeAuthSession } from '@spotify-confidence/testing/auth';
import { captureOutput } from '../helpers/capture.js';
import { createMockIntegration } from '../helpers/mock-integration.js';
import { runCli as run } from '../helpers/run-command.js';

const mockIntegration = createMockIntegration({
  detectPlugin: vi.fn().mockResolvedValue(true),
  detectMcpStatuses: vi.fn().mockResolvedValue({
    'confidence-flags': 'connected',
    'confidence-docs': 'connected',
  }),
});

const mockHasSkills = vi.fn().mockReturnValue(true);
const mockAuthenticate = vi.fn().mockResolvedValue({
  accessToken: buildTestJwt({ email: 'test@example.com' }),
  region: 'EU',
});

vi.mock('@spotify-confidence/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@spotify-confidence/core')>();
  return {
    ...actual,
    getIntegration: () => mockIntegration,
    getIntegrations: () => [mockIntegration],
    hasSkills: () => mockHasSkills(),
    authenticate: (...args: unknown[]) => mockAuthenticate(...args),
    startAuthentication: fakeAuthSession((opts: unknown) => mockAuthenticate(opts)),
  };
});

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

  it("passes the logged-in user's token to the chat session", async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();

    await run(['warehouse', 'setup', '--warehouse-type', 'bigquery', '--ide', 'claude']);

    const [{ token }] = vi.mocked(mockIntegration.launchChat).mock.calls[0] as [{ token: string }];
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
    expect(payload.email).toBe('existing@example.com');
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
    vi.mocked(mockIntegration.detectMcpStatuses).mockResolvedValueOnce({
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
    vi.mocked(mockIntegration.detectMcpStatuses).mockResolvedValueOnce({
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
