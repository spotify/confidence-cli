import { http, HttpResponse, restRequests, restReturns, server } from '@spotify-confidence/testing';
import { prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { createProjectDir, writeJsonFile } from '@spotify-confidence/testing/scaffold';
import { regionalUrl } from '@spotify-confidence/shared-kernel';
import { captureOutput } from '../helpers/capture.js';
import { itRequiresLogin } from '../helpers/requires-login.js';
import { runCli as run } from '../helpers/run-command.js';
import { simulateTTY } from '../helpers/simulate-tty.js';

const FLAGS_EU = regionalUrl('flags', 'EU');

const mockConfirm = vi.fn<() => Promise<boolean>>();

vi.mock('@inquirer/confirm', () => ({ default: () => mockConfirm() }));

describe('flags list', () => {
  it('outputs flags in table format', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    server.use(
      http.get(`${FLAGS_EU}/v1/flags`, () => {
        return HttpResponse.json({
          flags: [
            {
              name: 'flags/dark-mode',
              flagId: 'dark-mode',
              enabled: true,
              variants: [{ name: 'on' }, { name: 'off' }],
            },
            { name: 'flags/new-checkout', flagId: 'new-checkout', enabled: false, variants: [] },
          ],
        });
      }),
    );

    await run(['flags', 'list']);

    expect(output.stdout).toContain('dark-mode');
    expect(output.stdout).toContain('new-checkout');
    expect(output.stdout).toContain('enabled');
  });

  it('wraps response in JSON envelope with --json', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    server.use(
      http.get(`${FLAGS_EU}/v1/flags`, () => {
        return HttpResponse.json({
          flags: [{ name: 'flags/dark-mode', flagId: 'dark-mode', enabled: true, variants: [] }],
        });
      }),
    );

    await run(['flags', 'list', '--json']);

    const parsed = JSON.parse(output.stdout);
    expect(parsed.data).toHaveLength(1);
    expect(parsed.data[0].flagId).toBe('dark-mode');
  });

  it('shows empty message when no flags exist', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run(['flags', 'list', '--output', 'table']);

    expect(output.stdout).toContain('No flags found.');
  });

  it('reports API errors', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    server.use(
      http.get(`${FLAGS_EU}/v1/flags`, () => {
        return HttpResponse.json({ code: 500, message: 'Internal server error' }, { status: 500 });
      }),
    );

    await run(['flags', 'list']);

    expect(output.stderr).toContain('Internal server error');
  });
});

describe('flags get', () => {
  it('outputs flag details', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    server.use(
      http.get(`${FLAGS_EU}/v1/flags/dark-mode`, () => {
        return HttpResponse.json({
          name: 'flags/dark-mode',
          flagId: 'dark-mode',
          description: 'Toggle dark mode',
          enabled: true,
          variants: [
            { name: 'flags/dark-mode/variants/on' },
            { name: 'flags/dark-mode/variants/off' },
          ],
          rules: [],
        });
      }),
    );

    await run(['flags', 'get', 'dark-mode']);

    expect(output.stdout).toContain('dark-mode');
    expect(output.stdout).toContain('Toggle dark mode');
    expect(output.stdout).toContain('enabled');
  });

  it('outputs JSON with --json', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    server.use(
      http.get(`${FLAGS_EU}/v1/flags/dark-mode`, () => {
        return HttpResponse.json({ name: 'flags/dark-mode', flagId: 'dark-mode', enabled: true });
      }),
    );

    await run(['flags', 'get', 'dark-mode', '--json']);

    const parsed = JSON.parse(output.stdout);
    expect(parsed.data.flagId).toBe('dark-mode');
  });

  it('reports flag not found', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    server.use(
      http.get(`${FLAGS_EU}/v1/flags/missing`, () => {
        return HttpResponse.json({ code: 404, message: 'Flag not found' }, { status: 404 });
      }),
    );

    await run(['flags', 'get', 'missing']);

    expect(output.stderr).toContain('Flag not found');
  });

  it('reports an unreadable response instead of crashing', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    server.use(
      http.get(
        `${FLAGS_EU}/v1/flags/dark-mode`,
        () => new HttpResponse('not json', { status: 200 }),
      ),
    );

    await run(['flags', 'get', 'dark-mode']);

    expect(output.stderr).toContain('Invalid JSON response from API.');
    expect(process.exitCode).toBe(1);
  });

  it('reports the HTTP status text when the error body is not JSON', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    server.use(
      http.get(
        `${FLAGS_EU}/v1/flags/dark-mode`,
        () => new HttpResponse('<html>upstream</html>', { status: 502 }),
      ),
    );

    await run(['flags', 'get', 'dark-mode']);

    expect(output.stderr).toContain('Bad Gateway');
    expect(output.stderr).not.toContain('upstream');
  });

  it('keeps the message of an error with a string code', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    server.use(
      http.get(`${FLAGS_EU}/v1/flags/dark-mode`, () =>
        HttpResponse.json({ code: 'NOT_FOUND', message: 'No such flag' }, { status: 404 }),
      ),
    );

    await run(['flags', 'get', 'dark-mode']);

    expect(output.stderr).toContain('No such flag');
  });
});

describe('flags create', () => {
  it('creates a boolean flag with enabled and disabled variants by default', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    restReturns('flags', 'POST /v1/flags', { body: { name: 'flags/dark-mode' } });

    // Act
    await run(['flags', 'create', 'dark-mode', '-d', 'Dark theme']);

    // Assert
    expect(restRequests('flags')).toEqual([
      expect.objectContaining({
        params: { flagId: 'dark-mode' },
        body: {
          schema: { schema: { enabled: { boolSchema: {} } } },
          variants: [
            { name: 'flags/dark-mode/variants/disabled', value: { enabled: false } },
            { name: 'flags/dark-mode/variants/enabled', value: { enabled: true } },
          ],
          description: 'Dark theme',
        },
      }),
    ]);
  });

  it('uses the given variants and enables the flag for the named client', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    restReturns('iam', 'GET /v1/clients', {
      body: { clients: [{ name: 'clients/web', displayName: 'web-app' }] },
    });
    restReturns('flags', 'POST /v1/flags', { body: { name: 'flags/dark-mode' } });

    // Act
    await run([
      'flags',
      'create',
      'dark-mode',
      '--variant',
      'on={"enabled":true}',
      '--variant',
      'off={"enabled":false}',
      '--client',
      'web-app',
    ]);

    // Assert
    const post = restRequests('flags').find((request) => request.method === 'POST');
    expect(post?.body).toMatchObject({
      variants: [
        { name: 'flags/dark-mode/variants/on', value: { enabled: true } },
        { name: 'flags/dark-mode/variants/off', value: { enabled: false } },
      ],
      clients: ['clients/web'],
    });
  });

  it('rejects a --variant without a value instead of sending an empty one', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run(['flags', 'create', 'dark-mode', '--variant', 'on', '--variant', 'off']);

    expect(output.stderr).toContain('Variant "on" has no value');
    expect(restRequests('flags')).toHaveLength(0);
  });

  it('rejects a variant named for another flag', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run(['flags', 'create', 'dark-mode', '--variant', 'flags/other/variants/on={}']);

    expect(output.stderr).toContain('does not belong to flags/dark-mode');
    expect(restRequests('flags')).toHaveLength(0);
  });

  it('rejects a variant name with extra path segments', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run([
      'flags',
      'create',
      'dark-mode',
      '--variant',
      'flags/dark-mode/variants/on/extra={}',
    ]);

    expect(output.stderr).toContain('flags/dark-mode/variants/<id>');
    expect(restRequests('flags')).toHaveLength(0);
  });

  it('uses the --schema given', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run([
      'flags',
      'create',
      'theme',
      '--schema',
      '{"schema":{"color":{"stringSchema":{}}}}',
      '--variant',
      'red={"color":"red"}',
      '--dry-run',
    ]);

    expect(JSON.parse(output.stdout).request.body).toMatchObject({
      schema: { schema: { color: { stringSchema: {} } } },
      variants: [{ name: 'flags/theme/variants/red', value: { color: 'red' } }],
    });
  });

  it('rejects a --schema that is not in the API shape', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run(['flags', 'create', 'theme', '--schema', '{"color":{"stringSchema":{}}}']);

    expect(output.stderr).toContain('Schema must look like');
    expect(restRequests('flags')).toHaveLength(0);
  });

  it('reads variant objects and the schema from --from-file', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    using project = createProjectDir('empty');
    const file = writeJsonFile(project.path, 'flag.json', {
      variants: [
        { name: 'flags/my-flag/variants/enabled', value: { enabled: true } },
        { name: 'disabled', value: { enabled: false } },
      ],
      schema: { schema: { enabled: { boolSchema: {} } } },
    });

    // Act
    await run(['flags', 'create', 'my-flag', '--from-file', file, '--dry-run']);

    // Assert
    expect(output.stderr).not.toContain('unknown keys');
    expect(JSON.parse(output.stdout).request.body).toMatchObject({
      schema: { schema: { enabled: { boolSchema: {} } } },
      variants: [
        { name: 'flags/my-flag/variants/enabled', value: { enabled: true } },
        { name: 'flags/my-flag/variants/disabled', value: { enabled: false } },
      ],
    });
  });

  it('creates nothing when the client does not exist', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('iam', 'GET /v1/clients', {
      body: { clients: [{ name: 'clients/web', displayName: 'web-app' }] },
    });

    // Act
    await run(['flags', 'create', 'dark-mode', '--client', 'mobile']);

    // Assert
    expect(output.stderr).toContain('No client named "mobile"');
    expect(restRequests('flags')).toHaveLength(0);
  });

  it('prints the request in dry-run mode without sending', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run(['flags', 'create', 'dark-mode', '--client', 'web-app', '--dry-run']);

    expect(JSON.parse(output.stdout)).toMatchObject({
      request: { method: 'POST', path: '/v1/flags', params: { flagId: 'dark-mode' } },
      local: { client: 'web-app' },
    });
  });

  it('passes an API error through', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('flags', 'POST /v1/flags', {
      status: 409,
      body: { code: 6, message: 'flags/dark-mode already exists' },
    });

    // Act
    await run(['flags', 'create', 'dark-mode']);

    // Assert
    expect(output.stderr).toContain('already exists');
  });

  it('reads options from --from-file', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    using project = createProjectDir('empty');
    const file = writeJsonFile(project.path, 'flag.json', { description: 'From file' });

    // Act
    await run(['flags', 'create', 'dark-mode', '--from-file', file, '--dry-run']);

    // Assert
    expect(JSON.parse(output.stdout).request.body.description).toBe('From file');
  });
});

describe('flags update', () => {
  it('updates flag description', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    server.use(
      http.patch(`${FLAGS_EU}/v1/flags/dark-mode`, () => {
        return HttpResponse.json({
          name: 'flags/dark-mode',
          flagId: 'dark-mode',
          description: 'New description',
          enabled: true,
        });
      }),
    );

    await run(['flags', 'update', 'dark-mode', '--description', 'New description']);

    expect(output.stdout).toContain('dark-mode');
    expect(output.stdout).toContain('New description');
  });

  it('fails when no changes provided', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run(['flags', 'update', 'dark-mode']);

    expect(output.stderr).toContain('Provide at least one of');
  });

  it('reads options from --from-file', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    server.use(
      http.patch(`${FLAGS_EU}/v1/flags/dark-mode`, () => {
        return HttpResponse.json({
          name: 'flags/dark-mode',
          flagId: 'dark-mode',
          description: 'File desc',
          enabled: true,
        });
      }),
    );

    using dir = createProjectDir('empty');
    const file = writeJsonFile(dir.path, 'update.json', { description: 'File desc' });

    await run(['flags', 'update', 'dark-mode', '--from-file', file]);

    expect(output.stdout).toContain('File desc');
  });

  it('adds new variants after the existing ones, skipping ones the flag has', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    const on = { name: 'flags/dark-mode/variants/on', value: { enabled: true } };
    restReturns('flags', 'GET /v1/flags/dark-mode', {
      body: { name: 'flags/dark-mode', variants: [on] },
    });
    restReturns('flags', 'PATCH /v1/flags/dark-mode', { body: { name: 'flags/dark-mode' } });

    // Act
    await run([
      'flags',
      'update',
      'dark-mode',
      '--add-variant',
      'on={"enabled":true}',
      '--add-variant',
      'off={"enabled":false}',
    ]);

    // Assert
    const patch = restRequests('flags').find((request) => request.method === 'PATCH');
    expect(patch?.body).toEqual({
      variants: [on, { name: 'flags/dark-mode/variants/off', value: { enabled: false } }],
    });
    expect(patch?.params).toEqual({ updateMask: 'variants' });
  });

  it('refuses to add a variant the flag already has with a different value', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('flags', 'GET /v1/flags/dark-mode', {
      body: {
        name: 'flags/dark-mode',
        variants: [{ name: 'flags/dark-mode/variants/on', value: { enabled: true } }],
      },
    });

    // Act
    await run(['flags', 'update', 'dark-mode', '--add-variant', 'on={"enabled":false}']);

    // Assert
    expect(output.stderr).toContain('already exists on flag dark-mode with a different value');
    expect(restRequests('flags').some((request) => request.method === 'PATCH')).toBe(false);
  });

  it('points at --add-variant when an added variant has no value', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run(['flags', 'update', 'dark-mode', '--add-variant', 'on']);

    expect(output.stderr).toContain(`--add-variant on='{"enabled":true}'`);
  });

  it('prints request body in dry-run mode', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run(['flags', 'update', 'dark-mode', '--description', 'Test', '--dry-run']);

    expect(JSON.parse(output.stdout).request).toEqual({
      method: 'PATCH',
      path: '/v1/flags/dark-mode',
      params: { updateMask: 'description' },
      body: { description: 'Test' },
    });
  });
});

describe('flags toggle', () => {
  it('adds the client to the flag with --on', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    restReturns('iam', 'GET /v1/clients', {
      body: { clients: [{ name: 'clients/web', displayName: 'web-app' }] },
    });
    restReturns('flags', 'GET /v1/flags/dark-mode', {
      body: { name: 'flags/dark-mode', clients: ['clients/ios'] },
    });
    restReturns('flags', 'PATCH /v1/flags/dark-mode', { body: { name: 'flags/dark-mode' } });

    // Act
    await run(['flags', 'toggle', 'dark-mode', '--on', '--client', 'web-app']);

    // Assert
    const patch = restRequests('flags').find((request) => request.method === 'PATCH');
    expect(patch).toMatchObject({
      params: { updateMask: 'clients' },
      body: { clients: ['clients/ios', 'clients/web'] },
    });
  });

  it('removes the client from the flag with --off', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    restReturns('iam', 'GET /v1/clients', {
      body: { clients: [{ name: 'clients/web', displayName: 'web-app' }] },
    });
    restReturns('flags', 'GET /v1/flags/dark-mode', {
      body: { name: 'flags/dark-mode', clients: ['clients/ios', 'clients/web'] },
    });
    restReturns('flags', 'PATCH /v1/flags/dark-mode', { body: { name: 'flags/dark-mode' } });

    // Act
    await run(['flags', 'toggle', 'dark-mode', '--off', '--client', 'web-app']);

    // Assert
    const patch = restRequests('flags').find((request) => request.method === 'PATCH');
    expect(patch?.body).toEqual({ clients: ['clients/ios'] });
  });

  it('changes nothing when the flag is already in that state', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    restReturns('iam', 'GET /v1/clients', {
      body: { clients: [{ name: 'clients/web', displayName: 'web-app' }] },
    });
    restReturns('flags', 'GET /v1/flags/dark-mode', {
      body: { name: 'flags/dark-mode', clients: ['clients/web'] },
    });

    // Act
    await run(['flags', 'toggle', 'dark-mode', '--on', '--client', 'web-app']);

    // Assert
    expect(restRequests('flags').map((request) => request.method)).toEqual(['GET']);
  });

  it('accepts a client resource name without looking it up', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    restReturns('flags', 'GET /v1/flags/dark-mode', { body: { name: 'flags/dark-mode' } });
    restReturns('flags', 'PATCH /v1/flags/dark-mode', { body: { name: 'flags/dark-mode' } });

    // Act
    await run(['flags', 'toggle', 'dark-mode', '--on', '--client', 'clients/web']);

    // Assert
    expect(restRequests('iam')).toHaveLength(0);
  });

  it('prints the request in dry-run mode without sending', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run(['flags', 'toggle', 'dark-mode', '--off', '--client', 'web-app', '--dry-run']);

    expect(JSON.parse(output.stdout).local).toEqual({ client: 'web-app', enabled: false });
  });
});

describe('flags target', () => {
  it('shows targeting rules', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    server.use(
      http.get(`${FLAGS_EU}/v1/flags/dark-mode`, () => {
        return HttpResponse.json({
          name: 'flags/dark-mode',
          flagId: 'dark-mode',
          rules: [
            {
              name: 'flags/dark-mode/rules/rule-1',
              enabled: true,
              targetingKeySelector: 'targeting_key',
            },
          ],
        });
      }),
    );

    await run(['flags', 'target', 'dark-mode']);

    expect(output.stdout).toContain('rule-1');
    expect(output.stdout).toContain('true');
  });

  it('shows empty message when no rules', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    server.use(
      http.get(`${FLAGS_EU}/v1/flags/dark-mode`, () => {
        return HttpResponse.json({ name: 'flags/dark-mode', flagId: 'dark-mode', rules: [] });
      }),
    );

    await run(['flags', 'target', 'dark-mode', '--output', 'table']);

    expect(output.stdout).toContain('No targeting rules configured.');
  });

  it('adds a rule splitting buckets between the variants', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    restReturns('flags', 'GET /v1/flags/dark-mode', {
      body: {
        name: 'flags/dark-mode',
        variants: [
          { name: 'flags/dark-mode/variants/on' },
          { name: 'flags/dark-mode/variants/off' },
        ],
      },
    });
    restReturns('flags', 'POST /v1/segments', { body: { name: 'segments/s1' } });
    restReturns('flags', 'POST /v1/flags/dark-mode/rules', {
      body: { name: 'flags/dark-mode/rules/r1' },
    });

    // Act
    await run(['flags', 'target', 'dark-mode', '--add', 'on:80,off:20']);

    // Assert
    const rule = restRequests('flags').find((request) => request.path.endsWith('/rules'));
    expect(rule?.body).toMatchObject({
      segment: 'segments/s1',
      targetingKeySelector: 'user_id',
      assignmentSpec: {
        bucketCount: 10000,
        assignments: [
          {
            variant: { variant: 'flags/dark-mode/variants/on' },
            bucketRanges: [{ lower: 0, upper: 8000 }],
          },
          {
            variant: { variant: 'flags/dark-mode/variants/off' },
            bucketRanges: [{ lower: 8000, upper: 10000 }],
          },
        ],
      },
    });
  });

  it('sends the rest of the buckets to the next rule when allocations sum below 100', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    restReturns('flags', 'GET /v1/flags/dark-mode', {
      body: { name: 'flags/dark-mode', variants: [{ name: 'flags/dark-mode/variants/on' }] },
    });
    restReturns('flags', 'POST /v1/segments', { body: { name: 'segments/s1' } });
    restReturns('flags', 'POST /v1/flags/dark-mode/rules', {
      body: { name: 'flags/dark-mode/rules/r1' },
    });

    // Act
    await run(['flags', 'target', 'dark-mode', '--add', 'on:25']);

    // Assert
    const rule = restRequests('flags').find((request) => request.path.endsWith('/rules'));
    expect(rule?.body).toMatchObject({
      assignmentSpec: {
        assignments: [
          { bucketRanges: [{ lower: 0, upper: 2500 }] },
          { assignmentId: 'fallthrough', bucketRanges: [{ lower: 2500, upper: 10000 }] },
        ],
      },
    });
  });

  it('creates nothing when a variant does not exist', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('flags', 'GET /v1/flags/dark-mode', {
      body: { name: 'flags/dark-mode', variants: [{ name: 'flags/dark-mode/variants/on' }] },
    });

    // Act
    await run(['flags', 'target', 'dark-mode', '--add', 'nope:100']);

    // Assert
    expect(output.stderr).toContain('Variant nope does not exist');
    expect(restRequests('flags').map((request) => request.method)).toEqual(['GET']);
  });

  it('names the segment it created when the rule fails', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('flags', 'GET /v1/flags/dark-mode', {
      body: { name: 'flags/dark-mode', variants: [{ name: 'flags/dark-mode/variants/on' }] },
    });
    restReturns('flags', 'POST /v1/segments', { body: { name: 'segments/s1' } });
    restReturns('flags', 'POST /v1/flags/dark-mode/rules', {
      status: 400,
      body: { message: 'Invalid rule' },
    });

    // Act
    await run(['flags', 'target', 'dark-mode', '--add', 'on:100']);

    // Assert
    expect(output.stderr).toContain('Segment segments/s1 was created but no rule uses it.');
  });

  it('fails on invalid allocation format', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run(['flags', 'target', 'dark-mode', '--add', 'on80']);

    expect(output.stderr).toContain('Invalid allocation format');
  });

  it('reads the rule from --from-file', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();
    using project = createProjectDir('empty');
    const file = writeJsonFile(project.path, 'rule.json', {
      variantAllocations: { on: 100 },
      targetingKey: 'visitor_id',
    });

    // Act
    await run(['flags', 'target', 'dark-mode', '--from-file', file, '--dry-run']);

    // Assert
    expect(JSON.parse(output.stdout).local.then.body.targetingKeySelector).toBe('visitor_id');
  });

  it('does not overflow bucketCount when fractional allocations round up', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run(['flags', 'target', 'dark-mode', '--add', 'on:0.005,off:99.995', '--dry-run']);

    const spec = JSON.parse(output.stdout).local.then.body.assignmentSpec;
    expect(spec.bucketCount).toBe(10_000);
    const lastUpper = spec.assignments.at(-1).bucketRanges[0].upper;
    expect(lastUpper).toBe(spec.bucketCount);
  });
});

describe('flags archive', () => {
  it('archives after confirmation', async () => {
    using _auth = prepareAuthTokens('valid');
    using _tty = simulateTTY(true);
    using output = captureOutput();
    mockConfirm.mockResolvedValueOnce(true);
    server.use(
      http.post(`${FLAGS_EU}/v1/flags/dark-mode\\:archive`, () => {
        return HttpResponse.json({ name: 'flags/dark-mode', archived: true });
      }),
    );

    await run(['flags', 'archive', 'dark-mode']);

    expect(output.stdout).toContain('Flag "dark-mode" archived.');
  });

  it('aborts when user declines', async () => {
    using _auth = prepareAuthTokens('valid');
    using _tty = simulateTTY(true);
    using output = captureOutput();
    mockConfirm.mockResolvedValueOnce(false);

    await run(['flags', 'archive', 'dark-mode']);

    expect(output.stdout).toContain('Aborted.');
  });

  it('skips confirmation with --force', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    server.use(
      http.post(`${FLAGS_EU}/v1/flags/dark-mode\\:archive`, () => {
        return HttpResponse.json({ name: 'flags/dark-mode', archived: true });
      }),
    );

    await run(['flags', 'archive', 'dark-mode', '--force', '--output', 'table']);

    expect(output.stdout).toContain('Flag "dark-mode" archived.');
  });

  it('fails without TTY when --force is not set', async () => {
    using _auth = prepareAuthTokens('valid');
    using _tty = simulateTTY(false);
    using output = captureOutput();

    await run(['flags', 'archive', 'dark-mode']);

    expect(output.stderr).toContain('Cannot prompt for confirmation without a TTY');
  });

  it('prints request body in dry-run mode', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run(['flags', 'archive', 'dark-mode', '--dry-run']);

    expect(JSON.parse(output.stdout).request).toEqual({
      method: 'POST',
      path: '/v1/flags/dark-mode:archive',
    });
  });

  it('reports API errors', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    server.use(
      http.post(`${FLAGS_EU}/v1/flags/dark-mode\\:archive`, () => {
        return HttpResponse.json({ code: 404, message: 'Flag not found' }, { status: 404 });
      }),
    );

    await run(['flags', 'archive', 'dark-mode', '--force']);

    expect(output.stderr).toContain('Flag not found');
  });
});

describe('authentication', () => {
  itRequiresLogin(run, [['flags', 'list']]);
});
