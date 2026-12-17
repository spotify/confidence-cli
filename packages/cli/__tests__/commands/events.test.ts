import { describe, it, expect, mock } from 'bun:test';
import { restFails, restRequests, restReturns } from '@spotify-confidence/testing';
import { prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { createProjectDir, writeJsonFile } from '@spotify-confidence/testing/scaffold';

const mockConfirm = mock<() => Promise<boolean>>();

mock.module('@inquirer/confirm', () => ({ default: () => mockConfirm() }));

const { captureOutput } = await import('../helpers/capture.js');
const { itRequiresLogin } = await import('../helpers/requires-login.js');
const { runCli: sut } = await import('../helpers/run-command.js');
const { simulateTTY } = await import('../helpers/simulate-tty.js');

const PURCHASE = 'eventDefinitions/purchase';

describe('events list', () => {
  it('lists one page and keeps the page token', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('events', 'GET /v1/eventDefinitions', {
      body: { eventDefinitions: [{ name: PURCHASE }], nextPageToken: 'p2' },
    });

    // Act
    await sut(['events', 'list', '--json']);

    // Assert
    expect(JSON.parse(output.stdout)).toEqual({
      data: { eventDefinitions: [{ name: PURCHASE }], nextPageToken: 'p2' },
    });
  });

  it('prints one row per event definition', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('events', 'GET /v1/eventDefinitions', {
      body: {
        eventDefinitions: [
          { name: PURCHASE, displayName: 'purchase', schema: { amount: { doubleSchema: {} } } },
          { name: 'eventDefinitions/signup', displayName: 'signup' },
        ],
      },
    });

    // Act
    await sut(['events', 'list', '--output', 'table']);

    // Assert
    const rows = output.stdout.split('\n').filter((line) => line.includes('eventDefinitions/'));
    expect(rows).toHaveLength(2);
  });

  it('sends the page flags', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();

    await sut(['events', 'list', '--page-size', '5', '--page-token', 't']);

    expect(restRequests('events')[0].params).toEqual({ pageSize: '5', pageToken: 't' });
  });
});

describe('events get', () => {
  it.each(['purchase', PURCHASE])('gets the event definition named %j', async (name) => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('events', `GET /v1/${PURCHASE}`, { body: { name: PURCHASE } });

    // Act
    await sut(['events', 'get', name, '--json']);

    // Assert
    expect(JSON.parse(output.stdout)).toEqual({ data: { name: PURCHASE } });
  });

  it('prints the API error and exits nonzero', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('events', `GET /v1/${PURCHASE}`, {
      status: 404,
      body: { code: 5, message: 'Event definition not found' },
    });

    // Act
    await sut(['events', 'get', 'purchase']);

    // Assert
    expect(output.stderr).toContain('Event definition not found');
    expect(process.exitCode).toBe(1);
  });

  it.each(['a/b', '../x', 'has space'])('rejects the name %j before sending', async (name) => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();

    await sut(['events', 'get', name]);

    expect(restRequests('events')).toHaveLength(0);
  });
});

describe('events create', () => {
  it('sends the fields as the schema, with the chosen ID', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    restReturns('events', 'POST /v1/eventDefinitions', { body: { name: PURCHASE } });

    // Act
    await sut(['events', 'create', '--name', 'purchase', '--field', 'amount:double']);

    // Assert
    expect(restRequests('events')).toEqual([
      expect.objectContaining({
        params: { eventDefinitionId: 'purchase' },
        body: { schema: { amount: { doubleSchema: {} } } },
      }),
    ]);
  });

  it('reads the schema from --from-file', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    using project = createProjectDir('empty');
    const file = writeJsonFile(project.path, 'schema.json', { page: { stringSchema: {} } });

    // Act
    await sut(['events', 'create', '--name', 'purchase', '--from-file', file, '--dry-run']);

    // Assert
    expect(JSON.parse(output.stdout).request.body).toEqual({
      schema: { page: { stringSchema: {} } },
    });
  });

  it('reports an unknown outcome on a server error, without retrying', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('events', 'POST /v1/eventDefinitions', {
      status: 503,
      body: { message: 'Unavailable' },
    });

    // Act
    await sut(['events', 'create', '--name', 'purchase', '--field', 'amount:double']);

    // Assert
    expect(restRequests('events')).toHaveLength(1);
    expect(output.stderr).toContain('"confidence events get eventDefinitions/purchase"');
  });

  it.each([
    { field: 'amount', error: 'Invalid field format' },
    { field: 'amount:money', error: 'Unknown field type' },
  ])('rejects --field $field before sending', async ({ field, error }) => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await sut(['events', 'create', '--name', 'purchase', '--field', field]);

    expect(output.stderr).toContain(error);
    expect(restRequests('events')).toHaveLength(0);
  });

  it('fails when no fields or file are given', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await sut(['events', 'create', '--name', 'purchase']);

    expect(output.stderr).toContain('Provide at least one --field or --from-file.');
  });
});

describe('events update', () => {
  it('adds fields while keeping the existing ones', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    restReturns('events', `GET /v1/${PURCHASE}`, {
      body: { name: PURCHASE, schema: { amount: { doubleSchema: {} } } },
    });
    restReturns('events', `PATCH /v1/${PURCHASE}`, { body: { name: PURCHASE } });

    // Act
    await sut(['events', 'update', 'purchase', '--field', 'referrer:string']);

    // Assert
    const patch = restRequests('events').find((request) => request.method === 'PATCH');
    expect(patch).toMatchObject({
      params: { updateMask: 'schema' },
      body: { schema: { amount: { doubleSchema: {} }, referrer: { stringSchema: {} } } },
    });
  });

  it('does not update when the event definition cannot be read', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('events', `GET /v1/${PURCHASE}`, { status: 404, body: { message: 'Not found' } });

    // Act
    await sut(['events', 'update', 'purchase', '--field', 'referrer:string']);

    // Assert
    expect(output.stderr).toContain('Not found');
    expect(restRequests('events').map((request) => request.method)).toEqual(['GET']);
  });

  it('prints the update in dry-run mode without sending', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await sut(['events', 'update', 'purchase', '--field', 'referrer:string', '--dry-run']);

    expect(JSON.parse(output.stdout).request).toMatchObject({ method: 'PATCH' });
    expect(restRequests('events')).toHaveLength(0);
  });
});

describe('events delete', () => {
  it('deletes after confirmation', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using _tty = simulateTTY(true);
    using output = captureOutput();
    mockConfirm.mockResolvedValueOnce(true);
    restReturns('events', `DELETE /v1/${PURCHASE}`, { body: {} });

    // Act
    await sut(['events', 'delete', 'purchase', '--json']);

    // Assert
    expect(JSON.parse(output.stdout)).toEqual({ data: { name: PURCHASE, deleted: true } });
  });

  it('sends nothing when the user declines', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using _tty = simulateTTY(true);
    using output = captureOutput();
    mockConfirm.mockResolvedValueOnce(false);

    // Act
    await sut(['events', 'delete', 'purchase']);

    // Assert
    expect(output.stdout).toContain('Aborted.');
    expect(restRequests('events')).toHaveLength(0);
  });

  it('deletes without asking, even without a TTY, with --force', async () => {
    using _auth = prepareAuthTokens('valid');
    using _tty = simulateTTY(false);
    using _output = captureOutput();

    await sut(['events', 'delete', 'purchase', '--force']);

    expect(restRequests('events').map((request) => request.method)).toEqual(['DELETE']);
  });

  it('fails without a TTY when --force is not set', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using _tty = simulateTTY(false);
    using output = captureOutput();

    // Act
    await sut(['events', 'delete', 'purchase']);

    // Assert
    expect(output.stderr).toContain('Cannot prompt for confirmation without a TTY');
    expect(restRequests('events')).toHaveLength(0);
  });

  it('reports an unknown outcome when the connection drops', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restFails('events', `DELETE /v1/${PURCHASE}`);

    // Act
    await sut(['events', 'delete', 'purchase', '--force']);

    // Assert
    expect(output.stderr).toContain('outcome is unknown');
  });
});

describe('events usage', () => {
  it('queries the last --days days', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    restReturns('events', `POST /v1/${PURCHASE}/usage:query`, { body: {} });

    // Act
    await sut(['events', 'usage', 'purchase', '--days', '3']);

    // Assert
    const { startTime, endTime } = restRequests('events')[0].body as Record<string, string>;
    const days = (Date.parse(endTime) - Date.parse(startTime)) / 86_400_000;
    expect(days).toBeCloseTo(3, 1);
  });

  it('shows the hours with activity, with counts as numbers', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('events', `POST /v1/${PURCHASE}/usage:query`, {
      body: {
        usage: [
          { hourTime: '2026-12-01T10:00:00Z', publishCount: '150', validationFailedCount: '3' },
          { hourTime: '2026-12-01T11:00:00Z' },
        ],
      },
    });

    // Act
    await sut(['events', 'usage', 'purchase', '--json']);

    // Assert
    expect(JSON.parse(output.stdout).data.usage).toEqual([
      { hourTime: '2026-12-01T10:00:00Z', publishCount: 150, validationFailedCount: 3 },
    ]);
  });

  it('rejects --days outside 1-7', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await sut(['events', 'usage', 'purchase', '--days', '0']);

    expect(output.stderr).toContain('--days must be between 1 and 7');
    expect(restRequests('events')).toHaveLength(0);
  });
});

describe('authentication', () => {
  itRequiresLogin(sut, [['events', 'list']]);
});
