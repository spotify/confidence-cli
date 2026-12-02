import { setTimeout as delay } from 'node:timers/promises';
import {
  apiFailure,
  requireRecord,
  requireString,
  type ApiResponse,
} from '@spotify-confidence/core';
import type { DataRequest } from './api.js';
import { getOperation, sendOnce } from './operations.js';
import {
  checkResourceName,
  getResource,
  pickKeys,
  type CreatableType,
  type Projection,
  type Resource,
  type ResourceType,
} from './resources.js';
import { allowOnly, readJsonObject } from './input.js';
import { resourceName } from './options.js';
import { executeDataRequest } from './request.js';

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
] as const;
type JobState = (typeof JOB_STATES)[number];

const FAILED_STATES: ReadonlySet<JobState> = new Set(['FAILED', 'CANCELLED', 'STATE_UNSPECIFIED']);

export const DEFAULT_WAIT_SECONDS = 60;
export const MAX_WAIT_SECONDS = 3600;
const POLL_INTERVAL_MS = 1000;

export const SQL_JOBS: ResourceType & Pick<CreatableType, 'command'> = {
  collection: 'sqlJobs',
  command: 'data sql',
};

const withStateName: Projection = (job) => {
  // Proto JSON omits an enum field holding its default (0, STATE_UNSPECIFIED).
  const raw = job.state ?? 0;
  const state = typeof raw === 'number' ? JOB_STATES[raw] : raw;
  if (typeof state !== 'string' || !JOB_STATES.some((value) => value === state)) {
    throw new Error(`SQL job ${job.name} has an unsupported state.`);
  }
  return { ...job, state };
};

export async function previewSqlCmd(argv: Record<string, unknown>): Promise<void> {
  await executeDataRequest(argv, () => {
    const input = readJsonObject(argv['from-file'], 'SQL preview input');
    allowOnly(input, ['query'], 'SQL preview input');
    const query = requireString(input.query, 'query');
    const timeout = argv.timeout;
    if (typeof timeout !== 'number' || !(timeout > 0) || timeout > MAX_WAIT_SECONDS) {
      throw new Error(
        `--timeout must be a positive number of seconds, at most ${MAX_WAIT_SECONDS}.`,
      );
    }
    const wait = argv.wait === true;
    const request: DataRequest = { method: 'POST', path: '/v1/sqlQuery:preview', body: { query } };
    return {
      request,
      local: { wait, timeoutSeconds: timeout },
      run: async (token) => {
        const started = await sendOnce(token, request, {
          read: (data) => {
            const job = requireString(requireRecord(data, 'SQL preview response').job, 'job');
            checkResourceName(job, SQL_JOBS);
            return { job };
          },
          check: 'Check your warehouse query history',
        });
        if (!started.ok || !wait) return started;
        return waitForSqlJob(token, started.data.job, timeout * 1000);
      },
    };
  });
}

export async function sqlStatusCmd(argv: Record<string, unknown>): Promise<void> {
  await executeDataRequest(argv, () =>
    getOperation(SQL_JOBS, resourceName(argv, SQL_JOBS), withStateName),
  );
}

export async function sqlSchemaCmd(argv: Record<string, unknown>): Promise<void> {
  await executeDataRequest(argv, () =>
    getOperation(SQL_JOBS, resourceName(argv, SQL_JOBS), schemaOnly),
  );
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
    apiFailure(
      `${message} Inspect ${name} with "confidence ${SQL_JOBS.command} status". The job was not cancelled.`,
    );

  try {
    for (;;) {
      const result = await getResource(token, SQL_JOBS, name, { signal, project: withStateName });
      if (!result.ok) return fail(signal.aborted ? 'SQL wait timed out.' : result.error.message);
      const state = result.data.state as JobState;
      if (state === 'COMPLETED') return result;
      if (FAILED_STATES.has(state)) return fail(`SQL job ended in state ${state}.`);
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
