import {
  http,
  HttpResponse,
  mcpText,
  mcpToolFails,
  mcpToolReturns,
  server,
} from '@spotify-confidence/testing';
import { prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { createProjectDir, writeJsonFile } from '@spotify-confidence/testing/scaffold';
import { regionalUrl } from '@spotify-confidence/shared-kernel';
import { captureOutput } from '../helpers/capture.js';
import { expectToolCall } from '../helpers/mcp-calls.js';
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
  it('creates a flag via MCP', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mcpToolReturns(mcpText('Created flag: flags/dark-mode'));

    await run(['flags', 'create', 'dark-mode', '--variant', 'on', '--variant', 'off']);

    expect(output.stdout).toContain('dark-mode');
    expectToolCall('createFlag', expect.objectContaining({ flagName: 'dark-mode' }));
  });

  it('prints request body in dry-run mode', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run(['flags', 'create', 'dark-mode', '--variant', 'on', '--dry-run']);

    const parsed = JSON.parse(output.stdout);
    expect(parsed.flagKey).toBe('dark-mode');
    expect(parsed.variants).toEqual(['on']);
  });

  it('reports MCP errors', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mcpToolFails('Flag already exists');

    await run(['flags', 'create', 'existing-flag']);

    expect(output.stderr).toContain('Flag already exists');
  });

  it('reads options from --from-file', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mcpToolReturns(mcpText('Created flag'));

    using dir = createProjectDir('empty');
    const file = writeJsonFile(dir.path, 'flag.json', {
      description: 'From file',
      variants: ['a', 'b'],
    });

    await run(['flags', 'create', 'new-flag', '--from-file', file]);

    expect(output.stdout).toContain('Created flag');
    expectToolCall('createFlag', expect.objectContaining({ description: 'From file' }));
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

  it('prints request body in dry-run mode', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run(['flags', 'update', 'dark-mode', '--description', 'Test', '--dry-run']);

    const parsed = JSON.parse(output.stdout);
    expect(parsed.flagKey).toBe('dark-mode');
    expect(parsed.description).toBe('Test');
  });
});

describe('flags toggle', () => {
  it('enables a flag with --on via MCP', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mcpToolReturns(mcpText('Enabled flag dark-mode for client web-app'));

    await run(['flags', 'toggle', 'dark-mode', '--on', '--client', 'web-app']);

    expect(output.stdout).toContain('Enabled flag dark-mode');
    expectToolCall(
      'addFlagToClient',
      expect.objectContaining({ flagName: 'dark-mode', clientName: 'web-app' }),
    );
  });

  it('disables a flag with --off via MCP', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mcpToolReturns(mcpText('Disabled flag dark-mode for client web-app'));

    await run(['flags', 'toggle', 'dark-mode', '--off', '--client', 'web-app']);

    expect(output.stdout).toContain('Disabled flag dark-mode');
    expectToolCall(
      'removeFlagFromClient',
      expect.objectContaining({ flagName: 'dark-mode', clientName: 'web-app' }),
    );
  });

  it('prints request body in dry-run mode', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run(['flags', 'toggle', 'dark-mode', '--on', '--client', 'web-app', '--dry-run']);

    const parsed = JSON.parse(output.stdout);
    expect(parsed.flagKey).toBe('dark-mode');
    expect(parsed.enabled).toBe(true);
    expect(parsed.client).toBe('web-app');
  });

  it('reports MCP errors', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mcpToolFails('Flag not found');

    await run(['flags', 'toggle', 'dark-mode', '--on', '--client', 'web-app']);

    expect(output.stderr).toContain('Flag not found');
  });
});

describe('flags resolve', () => {
  it('resolves flag value', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mcpToolReturns(mcpText('Resolved: dark-mode = on (variant: on, reason: TARGETING_KEY_MATCH)'));

    await run([
      'flags',
      'resolve',
      'dark-mode',
      '--entity',
      'targeting_key',
      '--entity-value',
      'user-123',
      '--client',
      'web-app',
    ]);

    expect(output.stdout).toContain('dark-mode = on');
  });

  it('passes context pairs to MCP', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    mcpToolReturns(mcpText('Resolved'));

    await run([
      'flags',
      'resolve',
      'dark-mode',
      '--entity',
      'targeting_key',
      '--entity-value',
      'user-123',
      '--client',
      'web-app',
      '--context',
      'user=alice',
      '--context',
      'plan=premium',
    ]);

    expectToolCall(
      'resolveFlag',
      expect.objectContaining({
        flagName: 'dark-mode',
        clientName: 'web-app',
        context: JSON.stringify({ user: 'alice', plan: 'premium' }),
      }),
    );
  });

  it('fails on invalid context format', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run([
      'flags',
      'resolve',
      'dark-mode',
      '--entity',
      'targeting_key',
      '--entity-value',
      'u1',
      '--client',
      'web-app',
      '--context',
      'no-equals',
    ]);

    expect(output.stderr).toContain('Invalid context format');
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

  it('adds a targeting rule via MCP', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mcpToolReturns(mcpText('Added targeting rule'));

    await run(['flags', 'target', 'dark-mode', '--add', 'on:80,off:20']);

    expect(output.stdout).toContain('Added targeting rule');
    expectToolCall(
      'addTargetingRule',
      expect.objectContaining({
        flagName: 'dark-mode',
        variantAllocations: JSON.stringify({ on: 80, off: 20 }),
      }),
    );
  });

  it('fails on invalid allocation format', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run(['flags', 'target', 'dark-mode', '--add', 'bad-format']);

    expect(output.stderr).toContain('Invalid allocation format');
  });

  it('reads rule from --from-file', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mcpToolReturns(mcpText('Added targeting rule'));

    using dir = createProjectDir('empty');
    const file = writeJsonFile(dir.path, 'rule.json', {
      variantAllocations: { on: 90, off: 10 },
      targetingKey: 'user_id',
    });

    await run(['flags', 'target', 'dark-mode', '--from-file', file]);

    expect(output.stdout).toContain('Added targeting rule');
    expectToolCall(
      'addTargetingRule',
      expect.objectContaining({
        flagName: 'dark-mode',
        variantAllocations: JSON.stringify({ on: 90, off: 10 }),
        targetingKey: 'user_id',
      }),
    );
  });

  it('prints request body in dry-run mode', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run(['flags', 'target', 'dark-mode', '--add', 'on:80,off:20', '--dry-run']);

    const parsed = JSON.parse(output.stdout);
    expect(parsed.flagKey).toBe('dark-mode');
    expect(parsed.variantAllocations).toEqual({ on: 80, off: 20 });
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

    await run(['flags', 'archive', 'dark-mode', '--force']);

    expect(output.stdout).toContain('Flag "dark-mode" archived.');
    expect(mockConfirm).not.toHaveBeenCalled();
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

    const parsed = JSON.parse(output.stdout);
    expect(parsed).toEqual({ action: 'archive', flagKey: 'dark-mode' });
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
