import { setTimeout as delay } from 'node:timers/promises';
import {
  apiFailure,
  requireRecord,
  requireString,
  type ApiResponse,
} from '@spotify-confidence/core';
import {
  checkHint,
  checkResourceName,
  createOperation,
  getOperation,
  getResource,
  pickKeys,
  sendOnce,
  type Projection,
  type Resource,
  type ResourceType,
  type RestCall,
  type RestOperation,
} from '@network/rest/index.js';

export const ENTITIES: ResourceType = { service: 'metrics', collection: 'entities' };
export const FACT_TABLES: ResourceType = {
  collection: 'factTables',
  service: 'metrics',
  listCommand: 'data fact-tables list',
  getCommand: (name) => `data fact-tables get --name ${name}`,
  idParam: 'factTableId',
};

export const DIMENSION_TABLES: ResourceType = {
  collection: 'dimensionTables',
  service: 'metrics',
  listCommand: 'data dimension-tables list',
  getCommand: (name) => `data dimension-tables get --name ${name}`,
  idParam: 'dimensionTableId',
};

/**
 * Creates a fact or dimension table from the given body. `skipSqlPreview: true` is refused so the
 * service always validates the SQL.
 */
export function createTableOperation(
  type: ResourceType,
  body: Record<string, unknown>,
  id: string | undefined,
): RestOperation {
  if (body.skipSqlPreview === true) {
    throw new Error('skipSqlPreview: true is not supported: the service must validate the SQL.');
  }
  return createOperation(type, body, { id });
}

// confidence/metrics/v1 SqlJob.State, in enum order: proto JSON may send the number.
const JOB_STATES = [
  'STATE_UNSPECIFIED',
  'RUNNING',
  'COMPLETED',
  'FAILED',
  'CANCELLED',
  'PENDING',
  'PENDING_RETRY',
  'THROTTLED',
];

const FAILED_STATES: ReadonlySet<unknown> = new Set(['FAILED', 'CANCELLED']);

const POLL_INTERVAL_MS = 1000;

export const SQL_JOBS: ResourceType = {
  service: 'metrics',
  collection: 'sqlJobs',
  getCommand: (name) => `data sql status --name ${name}`,
};

const withStateName: Projection = (job) => {
  // Proto JSON omits an enum field holding its default (0, STATE_UNSPECIFIED).
  const raw = job.state ?? 0;
  return { ...job, state: typeof raw === 'number' ? (JOB_STATES[raw] ?? raw) : raw };
};

export function previewSqlOperation(opts: {
  query: string;
  wait: boolean;
  timeoutSeconds: number;
}): RestOperation {
  const { query, wait, timeoutSeconds } = opts;
  const request: RestCall = { method: 'POST', path: '/v1/sqlQuery:preview', body: { query } };
  return {
    request,
    local: { wait, timeoutSeconds },
    run: async (token) => {
      const started = await sendOnce(token, SQL_JOBS.service, request, {
        read: (data) => {
          const job = requireString(requireRecord(data, 'SQL preview response').job, 'job');
          checkResourceName(job, SQL_JOBS);
          return { job };
        },
        check: 'Check your warehouse query history',
      });
      if (!started.ok || !wait) return started;
      return waitForSqlJob(token, started.data.job, timeoutSeconds * 1000);
    },
  };
}

const schemaOnly: Projection = (job) => {
  const { name, state } = withStateName(job);
  const keys = ['successfulQueryResult', 'failedQueryResult', 'pendingQueryResult'] as const;
  const present = keys.filter((key) => job[key] !== undefined);
  if (present.length > 1) throw new Error('SQL job response must hold at most one query result.');

  const key = present[0];
  if (key === 'successfulQueryResult') {
    const result = requireRecord(job[key], key);
    return {
      name,
      state,
      schema: entries(result.schema, ['name', 'type', 'repeated']),
      issues: entries(result.issues, ['name', 'message']),
      tableIssues: entries(result.tableIssues, ['message', 'severity']),
    };
  }
  if (key === 'failedQueryResult') {
    return {
      name,
      state,
      schema: null,
      failedQueryResult: pickKeys(requireRecord(job[key], key), ['error', 'reason']),
    };
  }
  return { name, state, schema: null };
};

function entries(value: unknown, keys: readonly string[]): Record<string, unknown>[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error('SQL schema response has a malformed list.');
  return value.map((entry) => pickKeys(requireRecord(entry, 'SQL schema entry'), keys));
}

async function waitForSqlJob(
  token: string,
  name: string,
  timeoutMs: number,
): Promise<ApiResponse<Resource>> {
  const signal = AbortSignal.timeout(timeoutMs);
  const fail = (message: string) =>
    apiFailure(`${message} ${checkHint(SQL_JOBS, name)}. The job was not cancelled.`);

  try {
    for (;;) {
      const result = await getResource(token, SQL_JOBS, name, { signal, project: withStateName });
      if (!result.ok) return fail(signal.aborted ? 'SQL wait timed out.' : result.error.message);
      const { state } = result.data;
      if (state === 'COMPLETED') return result;
      if (FAILED_STATES.has(state)) return fail(`SQL job ended in state ${String(state)}.`);
      await delay(POLL_INTERVAL_MS, undefined, { signal });
    }
  } catch (err) {
    return fail(
      signal.aborted
        ? 'SQL wait timed out.'
        : err instanceof Error
          ? err.message
          : 'Could not check the SQL job.',
    );
  }
}

export function sqlStatusOperation(name: string): RestOperation {
  return getOperation(SQL_JOBS, name, withStateName);
}

/** The job's result schema and issues, never its sample rows. */
export function sqlSchemaOperation(name: string): RestOperation {
  return getOperation(SQL_JOBS, name, schemaOnly);
}
