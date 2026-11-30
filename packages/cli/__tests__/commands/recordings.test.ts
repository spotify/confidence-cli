import {
  mcpJson,
  mcpText,
  mcpToolCalls,
  mcpToolFails,
  mcpToolReturns,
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

  it('passes pagination args to MCP tool', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    mcpToolReturns(mcpJson({ recordingPolicies: [], nextPageToken: '' }));

    await run(['recordings', 'policy', 'list', '--page-token', 'abc123']);

    expectToolCall('listRecordingPolicies', expect.objectContaining({ pageToken: 'abc123' }));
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

  it('accepts custom audience percentage and sample rate', async () => {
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
      '--audience-percentage',
      '50',
      '--sample-rate',
      '0.5',
    ]);

    expectToolCall(
      'addRecordingRule',
      expect.objectContaining({
        stableAudiencePercentage: 50,
        sessionSampleRate: 0.5,
      }),
    );
  });
});

describe('recordings rule add validation', () => {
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
  it('formats context schema as table', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mcpToolReturns(
      mcpJson({
        fields: [
          { name: 'visitor_id', type: 'string', isEntity: true },
          { name: 'page_url', type: 'string', isEntity: false },
        ],
      }),
    );

    await run(['recordings', 'targeting-key', 'show', 'my-app', '--output', 'table']);

    expect(output.stdout).toContain('visitor_id');
    expect(output.stdout).toContain('yes');
    expect(output.stdout).toContain('page_url');
    expect(output.stdout).toContain('no');
  });
});

describe('recordings targeting-key add', () => {
  it('adds a context field', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    mcpToolReturns(mcpText('Added field: visitor_id'));

    await run([
      'recordings',
      'targeting-key',
      'add',
      '--field-name',
      'visitor_id',
      '--field-type',
      'string',
    ]);

    expect(output.stdout).toContain('visitor_id');
  });

  it('passes isEntity as string "true" by default', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    mcpToolReturns(mcpText('Added'));

    await run([
      'recordings',
      'targeting-key',
      'add',
      '--field-name',
      'visitor_id',
      '--field-type',
      'string',
    ]);

    expectToolCall(
      'addContextField',
      expect.objectContaining({
        fieldName: 'visitor_id',
        fieldType: 'string',
        isEntity: true,
      }),
    );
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

  it('prints payload for targeting-key add', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run([
      'recordings',
      'targeting-key',
      'add',
      '--field-name',
      'user_id',
      '--field-type',
      'string',
      '--dry-run',
    ]);

    const parsed = JSON.parse(output.stdout);
    expect(parsed.fieldName).toBe('user_id');
    expect(parsed.fieldType).toBe('string');
    expect(mcpToolCalls()).toHaveLength(0);
  });
});

describe('authentication', () => {
  itRequiresLogin(run, [
    ['recordings', 'policy', 'list'],
    ['recordings', 'targeting-key', 'show', 'my-app'],
  ]);
});
