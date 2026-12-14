import { FLAGS_RESOLVE_URL } from '@spotify-confidence/shared-kernel';
import { http, HttpResponse, server } from '@spotify-confidence/testing';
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

  it('rejects non-object --context JSON', async () => {
    using output = captureOutput();

    await run(['flags', 'eval', '--client-secret', 'sec', '--context', '[1,2,3]']);

    expect(output.stderr).toContain('--context must be a JSON object');
  });
});
