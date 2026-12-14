import { FLAGS_RESOLVE_URL } from '@spotify-confidence/shared-kernel';
import { http, HttpResponse, restReturns, server } from '@spotify-confidence/testing';
import { prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { captureOutput } from '../helpers/capture.js';
import { runCli as run } from '../helpers/run-command.js';

describe('flags eval', () => {
  it('evaluates a flag via the public resolve API without requiring login', async () => {
    // Arrange
    let capturedBody: unknown;
    server.use(
      http.post(FLAGS_RESOLVE_URL, async ({ request }) => {
        capturedBody = await request.json();
        return HttpResponse.json({
          resolvedFlags: [
            {
              flag: 'flags/checkout-v2',
              variant: 'flags/checkout-v2/variants/on',
              value: { enabled: true },
              reason: 'RESOLVE_REASON_MATCH',
            },
          ],
          resolveToken: 'tok-1',
        });
      }),
    );
    using output = captureOutput();

    // Act
    await run([
      'flags',
      'eval',
      'checkout-v2',
      '--client-secret',
      'secret-1234',
      '--context',
      '{"user_id":"u1"}',
      '--json',
    ]);

    // Assert
    expect(capturedBody).toEqual({
      clientSecret: 'secret-1234',
      evaluationContext: { user_id: 'u1' },
      flags: ['flags/checkout-v2'],
      apply: false,
    });
    const parsed = JSON.parse(output.stdout);
    expect(parsed.data.resolvedFlags[0]).toMatchObject({
      flag: 'flags/checkout-v2',
      value: { enabled: true },
    });
  });

  it('masks the client secret on --dry-run without sending a request', async () => {
    using output = captureOutput();

    await run([
      'flags',
      'eval',
      'checkout-v2',
      '--client-secret',
      'my-secret-9999',
      '--dry-run',
      '--json',
    ]);

    expect(output.stdout).not.toContain('my-secret-9999');
    expect(output.stdout).toContain('****9999');
  });

  it('does not turn an empty key into an apply for all flags', async () => {
    using output = captureOutput();

    await run(['flags', 'eval', '', '--client-secret', 'sec', '--apply', '--dry-run']);

    expect(output.stderr).toContain('Flag key must not be empty');
  });

  it('rejects an explicitly empty context', async () => {
    using output = captureOutput();

    await run(['flags', 'eval', '--client-secret', 'sec', '--context', '', '--dry-run']);

    expect(output.stderr).toContain('--context is not valid JSON');
  });

  it('rejects non-object --context JSON', async () => {
    using output = captureOutput();

    await run(['flags', 'eval', '--client-secret', 'sec', '--context', '[1,2,3]']);

    expect(output.stderr).toContain('--context must be a JSON object');
  });

  it('fetches the client secret automatically when --client is given', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    let capturedSecret: string | undefined;
    restReturns('iam', 'GET /v1/clients/default/credentials', {
      body: {
        clientCredentials: [
          {
            name: 'clients/default/credentials/c1',
            clientSecret: { secret: 'auto-fetched-secret' },
          },
        ],
      },
    });
    server.use(
      http.post(FLAGS_RESOLVE_URL, async ({ request }) => {
        const body = (await request.json()) as { clientSecret?: string };
        capturedSecret = body.clientSecret;
        return HttpResponse.json({
          resolvedFlags: [
            {
              flag: 'flags/checkout-v2',
              variant: 'flags/checkout-v2/variants/on',
              value: { enabled: true },
              reason: 'RESOLVE_REASON_MATCH',
            },
          ],
        });
      }),
    );
    using output = captureOutput();

    // Act
    await run(['flags', 'eval', 'checkout-v2', '--client', 'clients/default', '--json']);

    // Assert
    expect(capturedSecret).toBe('auto-fetched-secret');
    const parsed = JSON.parse(output.stdout);
    expect(parsed.data.resolvedFlags[0].value).toEqual({ enabled: true });
  });

  it('finds a usable credential after an empty page when evaluating all flags', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    restReturns('iam', 'GET /v1/clients', {
      body: { clients: [{ name: 'clients/web', displayName: 'Web' }] },
    });
    restReturns('iam', 'GET /v1/clients/web/credentials', ({ params }) => ({
      body:
        params.pageToken === 'next'
          ? {
              clientCredentials: [
                { name: 'clients/web/clientCredentials/web', clientSecret: { secret: 'web-test' } },
              ],
            }
          : { nextPageToken: 'next' },
    }));
    let body: unknown;
    server.use(
      http.post(FLAGS_RESOLVE_URL, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ resolveId: 'result' });
      }),
    );
    using output = captureOutput();

    // Act
    await run(['flags', 'eval', '--client', 'Web', '--apply', '--json']);

    // Assert
    expect(body).toEqual({
      clientSecret: 'web-test',
      flags: [],
      evaluationContext: {},
      apply: true,
    });
    expect(JSON.parse(output.stdout).data).toEqual({ resolveId: 'result' });
  });

  it('requires an explicit secret when credentials target different environments', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    restReturns('iam', 'GET /v1/clients/web/credentials', ({ params }) => ({
      body:
        params.pageToken === 'next'
          ? {
              clientCredentials: [
                {
                  name: 'clients/web/clientCredentials/prod',
                  clientSecret: { secret: 'prod-test' },
                  environments: ['environments/prod'],
                },
              ],
            }
          : {
              clientCredentials: [
                {
                  name: 'clients/web/clientCredentials/dev',
                  clientSecret: { secret: 'dev-test' },
                  environments: ['environments/dev'],
                },
              ],
              nextPageToken: 'next',
            },
    }));
    using output = captureOutput();

    // Act
    await run(['flags', 'eval', '--client', 'clients/web', '--apply']);

    // Assert
    expect(output.stderr).toContain('--client-secret');
  });

  it('fails clearly when --client has no credentials', async () => {
    using _auth = prepareAuthTokens('valid');
    restReturns('iam', 'GET /v1/clients/empty/credentials', { body: { clientCredentials: [] } });
    using output = captureOutput();

    await run(['flags', 'eval', 'checkout-v2', '--client', 'clients/empty']);

    expect(output.stderr).toContain('No client secret found');
  });
});
