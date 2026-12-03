import {
  mcpJson,
  mcpText,
  mcpToolCalls,
  mcpToolFails,
  mcpToolReturns,
  restRequests,
  restReturns,
} from '@spotify-confidence/testing';
import { prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { createProjectDir, writeJsonFile } from '@spotify-confidence/testing/scaffold';
import { captureOutput } from '../helpers/capture.js';
import { expectToolCall } from '../helpers/mcp-calls.js';
import { itRequiresLogin } from '../helpers/requires-login.js';
import { runCli as run } from '../helpers/run-command.js';

describe('recordings policy list', () => {
  it('formats policies as table', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mcpToolReturns(
      mcpJson({
        recordingPolicies: [
          { name: 'recordingPolicies/abc', displayName: 'my-app', clients: ['clients/1'] },
          { name: 'recordingPolicies/def', displayName: '', clients: ['clients/2'] },
        ],
        nextPageToken: '',
      }),
    );

    await run(['recordings', 'policy', 'list', '--output', 'table']);

    expect(output.stdout).toContain('my-app');
    expect(output.stdout).toContain('recordingPolicies/abc');
    expect(output.stdout).toContain('(unnamed)');
  });

  it('wraps response in JSON envelope with --json', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mcpToolReturns(
      mcpJson({
        recordingPolicies: [
          { name: 'recordingPolicies/abc', displayName: 'my-app', clients: ['clients/1'] },
        ],
        nextPageToken: '',
      }),
    );

    await run(['recordings', 'policy', 'list', '--json']);

    const parsed = JSON.parse(output.stdout);
    expect(parsed.data[0].name).toBe('recordingPolicies/abc');
  });

  it('shows next page token when present', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mcpToolReturns(
      mcpJson({
        recordingPolicies: [
          { name: 'recordingPolicies/abc', displayName: '', clients: ['clients/1'] },
        ],
        nextPageToken: 'next123',
      }),
    );

    await run(['recordings', 'policy', 'list', '--output', 'table']);

    expect(output.stdout).toContain('--page-token next123');
  });
});

describe('recordings policy create', () => {
  it('creates a recording policy', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mcpToolReturns(mcpText('Created recording policy: recordingPolicies/123'));

    await run([
      'recordings',
      'policy',
      'create',
      '--display-name',
      'my-app',
      '--client-name',
      'clients/456',
    ]);

    expect(output.stdout).toContain('recordingPolicies/123');
  });

  it('passes correct args to MCP tool', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    mcpToolReturns(mcpText('Created'));

    await run([
      'recordings',
      'policy',
      'create',
      '--display-name',
      'my-app',
      '--client-name',
      'clients/456',
    ]);

    expectToolCall(
      'createRecordingPolicy',
      expect.objectContaining({ displayName: 'my-app', clientName: 'clients/456' }),
    );
  });
});

describe('recordings policy get', () => {
  it('outputs policy details with rules', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mcpToolReturns(
      mcpJson({
        name: 'recordingPolicies/123',
        displayName: 'my-app',
        clients: ['clients/456'],
        rules: [{ name: 'rules/1', displayName: 'Record all', enabled: true }],
      }),
    );

    await run(['recordings', 'policy', 'get', 'recordingPolicies/123', '--output', 'table']);

    expect(output.stdout).toContain('recordingPolicies/123');
    expect(output.stdout).toContain('my-app');
    expect(output.stdout).toContain('Record all');
    expect(output.stdout).toContain('yes');
  });

  it('reports MCP errors', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mcpToolFails('Policy not found');

    await run(['recordings', 'policy', 'get', 'recordingPolicies/999']);

    expect(output.stderr).toContain('Policy not found');
  });
});

describe('recordings rule add', () => {
  it('adds a recording rule', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mcpToolReturns(mcpText('Added recording rule'));

    await run([
      'recordings',
      'rule',
      'add',
      '--policy',
      'recordingPolicies/123',
      '--targeting-key',
      'visitor_id',
    ]);

    expect(output.stdout).toContain('Added recording rule');
  });

  it('passes all params with defaults to MCP tool', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    mcpToolReturns(mcpText('Added'));

    await run([
      'recordings',
      'rule',
      'add',
      '--policy',
      'recordingPolicies/123',
      '--targeting-key',
      'visitor_id',
    ]);

    expectToolCall(
      'addRecordingRule',
      expect.objectContaining({
        recordingPolicy: 'recordingPolicies/123',
        displayName: 'Record all visitors',
        targetingKeySelector: 'visitor_id',
        stableAudiencePercentage: 100,
        sessionSampleRate: 1,
        enabled: false,
      }),
    );
  });
});

describe('recordings rule add validation', () => {
  it('reports missing options before asking the user to log in', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run(['recordings', 'rule', 'add']);

    expect(output.stderr).toContain('Missing required options: --policy, --targeting-key');
    expect(output.stderr).not.toContain('Not logged in');
  });

  it('names the missing options when neither flags nor a file provide them', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run(['recordings', 'rule', 'add']);

    expect(output.stderr).toContain('Missing required options: --policy, --targeting-key');
    expect(mcpToolCalls()).toHaveLength(0);
  });

  it('rejects an out-of-range audience percentage', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run([
      'recordings',
      'rule',
      'add',
      '--policy',
      'recordingPolicies/123',
      '--targeting-key',
      'visitor_id',
      '--audience-percentage',
      '150',
    ]);

    expect(output.stderr).toContain('audience-percentage must be between 0 and 100');
    expect(mcpToolCalls()).toHaveLength(0);
  });
});

describe('recordings rule add --from-file precedence', () => {
  const ruleAdd = ['recordings', 'rule', 'add'];

  it('uses file values when the flag is absent', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    using dir = createProjectDir('empty');
    const file = writeJsonFile(dir.path, 'rule.json', {
      policy: 'recordingPolicies/from-file',
      targetingKey: 'visitor_id',
    });

    await run([...ruleAdd, '--from-file', file]);

    expectToolCall(
      'addRecordingRule',
      expect.objectContaining({ recordingPolicy: 'recordingPolicies/from-file' }),
    );
  });

  it('lets file values override flag defaults', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    using dir = createProjectDir('empty');
    const file = writeJsonFile(dir.path, 'rule.json', {
      policy: 'recordingPolicies/123',
      targetingKey: 'visitor_id',
      displayName: 'From file',
      sampleRate: 0.25,
    });

    await run([...ruleAdd, '--from-file', file]);

    expectToolCall(
      'addRecordingRule',
      expect.objectContaining({ displayName: 'From file', sessionSampleRate: 0.25 }),
    );
  });

  it('lets explicit flags override file values', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    using dir = createProjectDir('empty');
    const file = writeJsonFile(dir.path, 'rule.json', {
      policy: 'recordingPolicies/from-file',
      targetingKey: 'visitor_id',
      audiencePercentage: 30,
    });

    await run([
      ...ruleAdd,
      '--from-file',
      file,
      '--policy',
      'recordingPolicies/from-flag',
      '--audience-percentage',
      '50',
    ]);

    expectToolCall(
      'addRecordingRule',
      expect.objectContaining({
        recordingPolicy: 'recordingPolicies/from-flag',
        stableAudiencePercentage: 50,
      }),
    );
  });
});

describe('recordings rule enable', () => {
  it('enables a recording rule', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mcpToolReturns(mcpText('Rule enabled'));

    await run(['recordings', 'rule', 'enable', 'recordingPolicies/123/rules/456']);

    expect(output.stdout).toContain('Rule enabled');
    expectToolCall(
      'setRecordingRuleEnabled',
      expect.objectContaining({ recordingRule: 'recordingPolicies/123/rules/456', enabled: true }),
    );
  });
});

describe('recordings rule disable', () => {
  it('disables a recording rule', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mcpToolReturns(mcpText('Rule disabled'));

    await run(['recordings', 'rule', 'disable', 'recordingPolicies/123/rules/456']);

    expect(output.stdout).toContain('Rule disabled');
    expectToolCall(
      'setRecordingRuleEnabled',
      expect.objectContaining({ recordingRule: 'recordingPolicies/123/rules/456', enabled: false }),
    );
  });
});

describe('recordings targeting-key show', () => {
  it('lists visible fields, entities first, for the named client', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('iam', 'GET /v1/clients', {
      body: { clients: [{ name: 'clients/web', displayName: 'my-app' }] },
    });
    restReturns('flags', 'POST /v1/clientEvaluationContextSchema:derive', {
      body: {
        mergedSchema: {
          schema: {
            page_url: { types: ['STRING_KIND'] },
            secret: { types: ['STRING_KIND'], hidden: true },
            visitor_id: {
              types: ['STRING_KIND'],
              semanticType: { entityReference: { entity: 'entities/visitor' } },
            },
            app_version: { types: ['STRING_KIND'], semanticType: { version: {} } },
          },
        },
      },
    });

    // Act
    await run(['recordings', 'targeting-key', 'show', 'my-app', '--json']);

    // Assert
    expect(restRequests('flags').at(-1)?.body).toEqual({ clients: ['clients/web'] });
    expect(JSON.parse(output.stdout).data.fields).toEqual([
      {
        name: 'visitor_id',
        displayName: '',
        types: 'string',
        entity: true,
        semanticType: 'entityReference',
      },
      {
        name: 'app_version',
        displayName: '',
        types: 'string',
        entity: false,
        semanticType: 'version',
      },
      { name: 'page_url', displayName: '', types: 'string', entity: false, semanticType: '' },
    ]);
  });

  it('names the available clients when none matches', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('iam', 'GET /v1/clients', {
      body: { clients: [{ name: 'clients/a', displayName: 'web' }] },
    });

    await run(['recordings', 'targeting-key', 'show', 'my-app']);

    expect(output.stderr).toContain('Available clients are: web');
  });
});

describe('recordings targeting-key add', () => {
  it('creates an entity field for all clients by default', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('flags', 'POST /v1/evaluationContextFieldOverrides', {
      body: { name: 'evaluationContextFieldOverrides/f1', field: 'visitor_id' },
    });

    // Act
    await run([
      'recordings',
      'targeting-key',
      'add',
      '--field-name',
      'visitor_id',
      '--field-type',
      'string',
      '--json',
    ]);

    // Assert
    expect(restRequests('flags').at(-1)?.body).toEqual({
      field: 'visitor_id',
      kind: 'STRING_KIND',
      semanticType: { entityReference: { entity: 'entities/visitor_id' } },
    });
    expect(JSON.parse(output.stdout).data.name).toBe('evaluationContextFieldOverrides/f1');
  });

  it('restricts the field to the named clients', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    restReturns('iam', 'GET /v1/clients', {
      body: { clients: [{ name: 'clients/w1', displayName: 'web' }] },
    });
    restReturns('flags', 'POST /v1/evaluationContextFieldOverrides', {
      body: { name: 'evaluationContextFieldOverrides/f1' },
    });

    // Act
    await run([
      'recordings',
      'targeting-key',
      'add',
      '--field-name',
      'plan',
      '--field-type',
      'string',
      '--no-is-entity',
      '--client',
      'web',
      '--client',
      'clients/other',
    ]);

    // Assert
    expect(restRequests('flags').at(-1)?.body).toEqual({
      field: 'plan',
      kind: 'STRING_KIND',
      clients: ['clients/w1', 'clients/other'],
    });
  });

  it('rejects an unknown field type before sending', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run(['recordings', 'targeting-key', 'add', '--field-name', 'x', '--field-type', 'date']);

    expect(output.stderr).toContain('Unsupported field type "date"');
    expect(restRequests('flags')).toHaveLength(0);
  });

  it('prints the request in dry-run mode without sending', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run([
      'recordings',
      'targeting-key',
      'add',
      '--field-name',
      'x',
      '--field-type',
      'number',
      '--dry-run',
    ]);

    expect(JSON.parse(output.stdout).request.body).toMatchObject({
      field: 'x',
      kind: 'NUMBER_KIND',
    });
    expect(restRequests('flags')).toHaveLength(0);
  });
});

describe('dry-run', () => {
  it('prints payload for policy create', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run([
      'recordings',
      'policy',
      'create',
      '--display-name',
      'my-app',
      '--client-name',
      'web',
      '--dry-run',
    ]);

    const parsed = JSON.parse(output.stdout);
    expect(parsed.displayName).toBe('my-app');
    expect(parsed.clientName).toBe('web');
    expect(mcpToolCalls()).toHaveLength(0);
  });

  it('prints payload for rule add', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run([
      'recordings',
      'rule',
      'add',
      '--policy',
      'recordingPolicies/abc',
      '--targeting-key',
      'visitor_id',
      '--dry-run',
    ]);

    const parsed = JSON.parse(output.stdout);
    expect(parsed.recordingPolicy).toBe('recordingPolicies/abc');
    expect(parsed.targetingKeySelector).toBe('visitor_id');
    expect(mcpToolCalls()).toHaveLength(0);
  });

  it('prints payload for rule enable', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run(['recordings', 'rule', 'enable', 'rules/123', '--dry-run']);

    const parsed = JSON.parse(output.stdout);
    expect(parsed.rule).toBe('rules/123');
    expect(parsed.enabled).toBe(true);
    expect(mcpToolCalls()).toHaveLength(0);
  });
});

describe('authentication', () => {
  itRequiresLogin(run, [
    ['recordings', 'policy', 'list'],
    ['recordings', 'targeting-key', 'show', 'my-app'],
  ]);
});
