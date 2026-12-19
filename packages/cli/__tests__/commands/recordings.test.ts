import { describe, it, expect } from 'bun:test';
import { restRequests, restReturns } from '@spotify-confidence/testing';
import { prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { createProjectDir, writeJsonFile } from '@spotify-confidence/testing/scaffold';
import { captureOutput } from '../helpers/capture.js';
import { simulateTTY } from '../helpers/simulate-tty.js';
import { itRequiresLogin } from '../helpers/requires-login.js';
import { runCli as run } from '../helpers/run-command.js';

const POLICY = {
  name: 'recordingPolicies/p1',
  displayName: 'Web',
  clients: ['clients/web'],
  createTime: '2026-12-01T00:00:00Z',
};

function policyExists(): void {
  restReturns('recording', 'GET /v1/recordingPolicies/p1', { body: POLICY });
}

const RULES = ['r1', 'r2', 'r3'].map((id) => `recordingPolicies/p1/rules/${id}`);

function policyHasRules(names: string[]): void {
  restReturns('recording', 'GET /v1/recordingPolicies/p1/rules', {
    body: { recordingRules: names.map((name, order) => ({ name, order })) },
  });
}

function ruleCreated(): void {
  restReturns('flags', 'POST /v1/segments', { body: { name: 'segments/s1' } });
  restReturns('recording', 'POST /v1/recordingPolicies/p1/rules', ({ body }) => ({
    body: { ...(body as object), name: 'recordingPolicies/p1/rules/r1' },
  }));
}

describe('recordings policy list', () => {
  it('shows each policy with its clients', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('recording', 'GET /v1/recordingPolicies', {
      body: { recordingPolicies: [POLICY] },
    });

    await run(['recordings', 'policy', 'list', '--output', 'table']);

    expect(output.stdout).toMatch(/recordingPolicies\/p1.*Web.*clients\/web/u);
  });

  it('keeps the clients column aligned when a display name is long', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('recording', 'GET /v1/recordingPolicies', {
      body: {
        recordingPolicies: [
          POLICY,
          { ...POLICY, name: 'recordingPolicies/p2', displayName: 'a-display-name-over-twenty' },
        ],
      },
    });

    // Act
    await run(['recordings', 'policy', 'list', '--output', 'table']);

    // Assert
    const [header, , ...rows] = output.stdout.trimEnd().split('\n');
    const column = header.indexOf('Clients');
    expect(rows.map((row) => row.indexOf('clients/'))).toEqual([column, column]);
  });

  it('prints the policies as a JSON array', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('recording', 'GET /v1/recordingPolicies', {
      body: { recordingPolicies: [POLICY] },
    });

    await run(['recordings', 'policy', 'list', '--json']);

    expect(JSON.parse(output.stdout).data).toEqual([
      { name: 'recordingPolicies/p1', displayName: 'Web', clients: ['clients/web'] },
    ]);
  });

  it('follows every page with --all', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('recording', 'GET /v1/recordingPolicies', ({ params }) =>
      params.pageToken === 'next'
        ? { body: { recordingPolicies: [{ ...POLICY, name: 'recordingPolicies/p2' }] } }
        : { body: { recordingPolicies: [POLICY], nextPageToken: 'next' } },
    );

    // Act
    await run(['recordings', 'policy', 'list', '--all', '--json']);

    // Assert
    expect(JSON.parse(output.stdout).data.map((p: { name: string }) => p.name)).toEqual([
      'recordingPolicies/p1',
      'recordingPolicies/p2',
    ]);
  });
});

describe('recordings policy create', () => {
  it('creates the policy for the client named by its display name', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('iam', 'GET /v1/clients', {
      body: { clients: [{ name: 'clients/web', displayName: 'web-app' }] },
    });
    restReturns('recording', 'POST /v1/recordingPolicies', { body: POLICY });

    // Act
    await run([
      'recordings',
      'policy',
      'create',
      '--display-name',
      'Web',
      '--client-name',
      'web-app',
      '--json',
    ]);

    // Assert
    expect(restRequests('recording')[0].body).toEqual({
      displayName: 'Web',
      clients: ['clients/web'],
    });
    expect(JSON.parse(output.stdout).data.name).toBe('recordingPolicies/p1');
  });

  it('names the known clients when the client does not exist', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('iam', 'GET /v1/clients', {
      body: { clients: [{ name: 'clients/web', displayName: 'web-app' }] },
    });

    await run(['recordings', 'policy', 'create', '--display-name', 'Web', '--client-name', 'ios']);

    expect(output.stderr).toContain('No client named "ios". Available clients are: web-app');
    expect(restRequests('recording')).toHaveLength(0);
  });
});

describe('recordings policy get', () => {
  it('shows the policy and its rules in evaluation order', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    policyExists();
    restReturns('recording', 'GET /v1/recordingPolicies/p1/rules', {
      body: {
        recordingRules: [
          { name: 'recordingPolicies/p1/rules/second', order: 1, enabled: false },
          {
            name: 'recordingPolicies/p1/rules/first',
            order: 0,
            enabled: true,
            segment: 'segments/s1',
            sessionSampleRate: 0.5,
            labels: { displayName: 'Half of visitors' },
          },
        ],
      },
    });

    // Act
    await run(['recordings', 'policy', 'get', 'p1', '--json']);

    // Assert
    const { rules } = JSON.parse(output.stdout).data;
    expect(rules.map((r: { name: string }) => r.name)).toEqual([
      'recordingPolicies/p1/rules/first',
      'recordingPolicies/p1/rules/second',
    ]);
    expect(rules[0]).toMatchObject({
      displayName: 'Half of visitors',
      enabled: true,
      sessionSampleRate: 0.5,
    });
  });

  it('says so when the policy has no rules', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    policyExists();
    restReturns('recording', 'GET /v1/recordingPolicies/p1/rules', { body: {} });

    await run(['recordings', 'policy', 'get', 'recordingPolicies/p1', '--output', 'table']);

    expect(output.stdout).toContain('No rules configured.');
  });
});

describe('recordings rule add', () => {
  it('creates a segment for the audience and a rule that uses it', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    policyExists();
    ruleCreated();

    // Act
    await run([
      'recordings',
      'rule',
      'add',
      '--policy',
      'p1',
      '--targeting-key',
      'visitor_id',
      '--audience-percentage',
      '20',
      '--sample-rate',
      '0.5',
    ]);

    // Assert
    expect(restRequests('flags').find((r) => r.path === '/v1/segments')?.body).toMatchObject({
      allocation: { proportion: { value: '0.2' } },
    });
    expect(restRequests('recording').find((r) => r.method === 'POST')?.body).toEqual({
      segment: 'segments/s1',
      enabled: false,
      sessionSampleRate: 0.5,
      targetingKeySelector: 'visitor_id',
      labels: { cliCreated: 'true', displayName: 'Record all visitors' },
    });
  });

  it('names the leftover segment when the rule cannot be created', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    policyExists();
    restReturns('flags', 'POST /v1/segments', { body: { name: 'segments/s1' } });
    restReturns('recording', 'POST /v1/recordingPolicies/p1/rules', {
      status: 400,
      body: { message: 'bad rule' },
    });

    // Act
    await run(['recordings', 'rule', 'add', '--policy', 'p1', '--targeting-key', 'visitor_id']);

    // Assert
    expect(output.stderr).toContain('Segment segments/s1 was created but no rule uses it.');
    expect(process.exitCode).toBe(1);
  });

  it('creates nothing when the policy does not exist', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    restReturns('recording', 'GET /v1/recordingPolicies/p1', {
      status: 404,
      body: { message: 'not found' },
    });

    await run(['recordings', 'rule', 'add', '--policy', 'p1', '--targeting-key', 'visitor_id']);

    expect(restRequests('flags').filter((r) => r.method === 'POST')).toHaveLength(0);
    expect(process.exitCode).toBe(1);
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

  it('rejects an out-of-range audience percentage', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run([
      'recordings',
      'rule',
      'add',
      '--policy',
      'p1',
      '--targeting-key',
      'visitor_id',
      '--audience-percentage',
      '150',
    ]);

    expect(output.stderr).toContain('audience-percentage must be between 0 and 100');
    expect(restRequests('recording')).toHaveLength(0);
  });
});

describe('recordings rule add --from-file precedence', () => {
  const ruleAdd = ['recordings', 'rule', 'add'];
  const ruleBody = () => restRequests('recording').find((r) => r.method === 'POST')?.body;

  it('uses file values when the flag is absent', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    using dir = createProjectDir('empty');
    policyExists();
    ruleCreated();
    const file = writeJsonFile(dir.path, 'rule.json', { policy: 'p1', targetingKey: 'visitor_id' });

    await run([...ruleAdd, '--from-file', file]);

    expect(ruleBody()).toMatchObject({ targetingKeySelector: 'visitor_id' });
  });

  it('lets file values override flag defaults', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    using dir = createProjectDir('empty');
    policyExists();
    ruleCreated();
    const file = writeJsonFile(dir.path, 'rule.json', {
      policy: 'p1',
      targetingKey: 'visitor_id',
      displayName: 'From file',
      sampleRate: 0.25,
    });

    await run([...ruleAdd, '--from-file', file]);

    expect(ruleBody()).toMatchObject({
      sessionSampleRate: 0.25,
      labels: { cliCreated: 'true', displayName: 'From file' },
    });
  });

  it('lets explicit flags override file values', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    using dir = createProjectDir('empty');
    policyExists();
    ruleCreated();
    const file = writeJsonFile(dir.path, 'rule.json', {
      policy: 'other',
      targetingKey: 'visitor_id',
      sampleRate: 0.3,
    });

    // Act
    await run([...ruleAdd, '--from-file', file, '--policy', 'p1', '--sample-rate', '0.5']);

    // Assert
    expect(ruleBody()).toMatchObject({ sessionSampleRate: 0.5 });
  });
});

describe.each([
  ['enable', true],
  ['disable', false],
] as const)('recordings rule %s', (action, enabled) => {
  it(`sets enabled to ${enabled} and nothing else`, async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    restReturns('recording', 'PATCH /v1/recordingPolicies/p1/rules/r1', {
      body: { name: 'recordingPolicies/p1/rules/r1', enabled },
    });

    await run(['recordings', 'rule', action, 'recordingPolicies/p1/rules/r1']);

    const [request] = restRequests('recording');
    expect(request.params).toMatchObject({ updateMask: 'enabled' });
    expect(request.body).toEqual({ enabled });
  });

  it('rejects a rule that is not a full rule name', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run(['recordings', 'rule', action, 'r1']);

    expect(output.stderr).toContain('recordingPolicies/<policy>/rules/<rule>');
    expect(restRequests('recording')).toHaveLength(0);
  });
});

describe('recordings policy update', () => {
  it('changes only the fields that are passed', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('recording', 'PATCH /v1/recordingPolicies/p1', ({ body }) => ({
      body: { ...POLICY, ...(body as object) },
    }));

    // Act
    await run(['recordings', 'policy', 'update', 'p1', '--display-name', 'Checkout', '--json']);

    // Assert
    expect(restRequests('recording')[0]).toMatchObject({
      params: { updateMask: 'displayName' },
      body: { displayName: 'Checkout' },
    });
    expect(JSON.parse(output.stdout).data.displayName).toBe('Checkout');
  });

  it('replaces the client when --client-name is passed', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    restReturns('recording', 'PATCH /v1/recordingPolicies/p1', { body: POLICY });

    // Act
    await run([
      'recordings',
      'policy',
      'update',
      'p1',
      '--display-name',
      'Web',
      '--client-name',
      'clients/app',
    ]);

    // Assert
    expect(restRequests('recording')[0]).toMatchObject({
      params: { updateMask: 'displayName,clients' },
      body: { displayName: 'Web', clients: ['clients/app'] },
    });
  });

  it('fails without a field to change', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run(['recordings', 'policy', 'update', 'p1']);

    expect(output.stderr).toContain('Pass --display-name, --client-name or both.');
    expect(restRequests('recording')).toHaveLength(0);
  });
});

describe('recordings policy delete', () => {
  it('deletes a policy that has no rules', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    policyHasRules([]);
    restReturns('recording', 'DELETE /v1/recordingPolicies/p1', { body: {} });

    // Act
    await run(['recordings', 'policy', 'delete', 'p1', '--force', '--output', 'table']);

    // Assert
    expect(restRequests('recording').at(-1)).toMatchObject({ method: 'DELETE', params: {} });
    expect(output.stdout).toContain('Recording policy recordingPolicies/p1 deleted.');
  });

  it('keeps a policy that still has rules', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    policyHasRules(RULES.slice(0, 2));

    // Act
    await run(['recordings', 'policy', 'delete', 'p1', '--force']);

    // Assert
    expect(output.stderr).toContain('has 2 rules. Pass --with-rules');
    expect(restRequests('recording').map((request) => request.method)).toEqual(['GET']);
  });

  it('deletes the rules too with --with-rules', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    restReturns('recording', 'DELETE /v1/recordingPolicies/p1', { body: {} });

    await run(['recordings', 'policy', 'delete', 'p1', '--with-rules', '--force']);

    expect(restRequests('recording')).toMatchObject([
      { method: 'DELETE', params: { force: 'true' } },
    ]);
  });

  it('asks for confirmation, and fails without a terminal to ask in', async () => {
    using _auth = prepareAuthTokens('valid');
    using _tty = simulateTTY(false);
    using output = captureOutput();

    await run(['recordings', 'policy', 'delete', 'p1']);

    expect(output.stderr).toContain('Cannot prompt for confirmation without a TTY');
    expect(restRequests('recording')).toHaveLength(0);
  });
});

describe('recordings rule delete', () => {
  it('deletes the rule and says its segment was kept', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('recording', 'DELETE /v1/recordingPolicies/p1/rules/r1', { body: {} });

    // Act
    await run(['recordings', 'rule', 'delete', RULES[0], '--force', '--output', 'table']);

    // Assert
    expect(restRequests('recording')).toMatchObject([{ method: 'DELETE' }]);
    expect(output.stdout).toContain(
      `Recording rule ${RULES[0]} deleted. The segment it used was kept.`,
    );
  });
});

describe('recordings rule reorder', () => {
  it('sends every rule in the given order, accepting rule IDs', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    policyHasRules(RULES);
    restReturns('recording', 'POST /v1/recordingPolicies/p1/rules:reorder', { body: {} });

    // Act
    await run([
      'recordings',
      'rule',
      'reorder',
      'r3',
      RULES[0],
      'r2',
      '--policy',
      'p1',
      '--output',
      'table',
    ]);

    // Assert
    expect(restRequests('recording').at(-1)?.body).toEqual({
      rules: [RULES[2], RULES[0], RULES[1]],
    });
    expect(output.stdout).toContain(`1. ${RULES[2]}`);
  });

  it('names the rules that are missing or not in the policy, without sending', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    policyHasRules(RULES);

    // Act
    await run(['recordings', 'rule', 'reorder', 'r2', 'r1', 'r9', '--policy', 'p1']);

    // Assert
    expect(output.stderr).toContain(`Missing: ${RULES[2]}.`);
    expect(output.stderr).toContain('Not in the policy: recordingPolicies/p1/rules/r9.');
    expect(restRequests('recording').map((request) => request.method)).toEqual(['GET']);
  });

  it.each([
    { rules: ['r1', 'r1'], error: 'Each rule may be listed once.' },
    {
      rules: ['recordingPolicies/p2/rules/r1'],
      error: 'These rules are not in recordingPolicies/p1',
    },
  ])('rejects $rules before logging in', async ({ rules, error }) => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run(['recordings', 'rule', 'reorder', ...rules, '--policy', 'p1']);

    expect(output.stderr).toContain(error);
    expect(output.stderr).not.toContain('Not logged in');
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
  it('prints the policy create request without sending it', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run([
      'recordings',
      'policy',
      'create',
      '--display-name',
      'Web',
      '--client-name',
      'clients/web',
      '--dry-run',
    ]);

    expect(JSON.parse(output.stdout).request).toMatchObject({
      method: 'POST',
      path: '/v1/recordingPolicies',
      body: { displayName: 'Web', clients: ['clients/web'] },
    });
    expect(restRequests('recording')).toHaveLength(0);
  });

  it('prints both rule add requests without sending them', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run([
      'recordings',
      'rule',
      'add',
      '--policy',
      'p1',
      '--targeting-key',
      'visitor_id',
      '--dry-run',
    ]);

    const parsed = JSON.parse(output.stdout);
    expect(parsed.request.path).toBe('/v1/segments');
    expect(parsed.local.then.path).toBe('/v1/recordingPolicies/p1/rules');
    expect(restRequests('flags')).toHaveLength(0);
  });

  it('prints the rule enable request without sending it', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run(['recordings', 'rule', 'enable', 'recordingPolicies/p1/rules/r1', '--dry-run']);

    expect(JSON.parse(output.stdout).request).toMatchObject({
      method: 'PATCH',
      path: '/v1/recordingPolicies/p1/rules/r1',
      body: { enabled: true },
    });
  });
});

describe('authentication', () => {
  itRequiresLogin(run, [
    ['recordings', 'policy', 'list'],
    ['recordings', 'policy', 'get', 'p1'],
    ['recordings', 'policy', 'create', '--display-name', 'Web', '--client-name', 'clients/web'],
    ['recordings', 'rule', 'add', '--policy', 'p1', '--targeting-key', 'visitor_id'],
    ['recordings', 'rule', 'enable', 'recordingPolicies/p1/rules/r1'],
    ['recordings', 'policy', 'update', 'p1', '--display-name', 'Web'],
    ['recordings', 'policy', 'delete', 'p1', '--force'],
    ['recordings', 'rule', 'delete', 'recordingPolicies/p1/rules/r1', '--force'],
    ['recordings', 'rule', 'reorder', 'r1', '--policy', 'p1'],
    ['recordings', 'targeting-key', 'show', 'my-app'],
  ]);
});
