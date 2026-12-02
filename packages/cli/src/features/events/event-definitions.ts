import type { JsonObject } from '@spotify-confidence/shared-kernel';
import { isRecord, requireRecord, requireString } from '@spotify-confidence/core';
import {
  checkResourceName,
  createOperation,
  executeDataRequest,
  getOperation,
  getResource,
  listOperation,
  listOptions,
  qualify,
  readResource,
  send,
  sendOnce,
  type CreatableType,
  type DataRequest,
} from '@features/data/index.js';
import { resolveInput } from '@input/index.js';
import { validateRange } from '@utils/index.js';
import { parseFieldArg } from './field-spec.js';

const DAY_MS = 24 * 60 * 60 * 1000;
// The service rejects a start more than 7 days before its own clock, which runs ahead of ours
// by the time the request arrives.
const CLOCK_MARGIN_MS = 60 * 1000;

export const EVENT_DEFINITIONS: CreatableType = {
  service: 'events',
  collection: 'eventDefinitions',
  idParam: 'eventDefinitionId',
  listCommand: 'events list',
  getCommand: (name) => `events get ${name}`,
};

function eventName(argv: Record<string, unknown>): string {
  const raw = requireString(argv.name, 'Event definition name');
  const prefix = `${EVENT_DEFINITIONS.collection}/`;
  const name = raw.startsWith(prefix) ? raw : qualify(EVENT_DEFINITIONS, raw);
  checkResourceName(name, EVENT_DEFINITIONS);
  return name;
}

function fieldSchema(argv: Record<string, unknown>): JsonObject {
  const specs = (argv.field as string[] | undefined) ?? [];
  return Object.fromEntries(specs.map(parseFieldArg));
}

export async function listEvents(argv: Record<string, unknown>): Promise<void> {
  await executeDataRequest(argv, () => listOperation(EVENT_DEFINITIONS, listOptions(argv)));
}

export async function getEvent(argv: Record<string, unknown>): Promise<void> {
  await executeDataRequest(argv, () => getOperation(EVENT_DEFINITIONS, eventName(argv)));
}

export async function createEvent(argv: Record<string, unknown>): Promise<void> {
  await executeDataRequest(argv, () => {
    const id = requireString(argv.name, '--name');
    checkResourceName(qualify(EVENT_DEFINITIONS, id), EVENT_DEFINITIONS);
    const schema = resolveInput<JsonObject>(argv, () => fieldSchema(argv));
    if (Object.keys(schema).length === 0) {
      throw new Error('Provide at least one --field or --from-file.');
    }
    return createOperation(EVENT_DEFINITIONS, { schema }, id);
  });
}

export async function updateEvent(argv: Record<string, unknown>): Promise<void> {
  await executeDataRequest(argv, () => {
    const name = eventName(argv);
    const added = fieldSchema(argv);
    if (Object.keys(added).length === 0) throw new Error('Provide at least one --field to add.');
    const request: DataRequest = {
      method: 'PATCH',
      path: `/v1/${name}`,
      params: { updateMask: 'schema' },
      body: { schema: added },
    };
    return {
      request,
      local: { keepsExistingFields: true },
      run: async (token) => {
        const current = await getResource(token, EVENT_DEFINITIONS, name);
        if (!current.ok) return current;
        const existing = isRecord(current.data.schema) ? current.data.schema : {};
        return sendOnce(
          token,
          EVENT_DEFINITIONS.service,
          { ...request, body: { schema: { ...existing, ...added } } },
          {
            read: (data) => readResource(EVENT_DEFINITIONS, data, name),
            check: `Check "confidence ${EVENT_DEFINITIONS.getCommand(name)}"`,
          },
        );
      },
    };
  });
}

export async function deleteEvent(argv: Record<string, unknown>): Promise<void> {
  await executeDataRequest(argv, () => {
    const name = eventName(argv);
    const request: DataRequest = { method: 'DELETE', path: `/v1/${name}` };
    return {
      request,
      confirm: `Delete event definition "${name}"? This cannot be undone.`,
      run: (token) =>
        sendOnce(token, EVENT_DEFINITIONS.service, request, {
          read: () => ({ name, deleted: true }),
          check: `Check "confidence ${EVENT_DEFINITIONS.getCommand(name)}"`,
        }),
    };
  });
}

export async function eventUsage(argv: Record<string, unknown>): Promise<void> {
  await executeDataRequest(argv, () => {
    const name = eventName(argv);
    const days = argv.days;
    validateRange(days, '--days', 1, 7);
    const end = Date.now();
    const request: DataRequest = {
      method: 'POST',
      path: `/v1/${name}/usage:query`,
      body: {
        startTime: new Date(end - (days as number) * DAY_MS + CLOCK_MARGIN_MS).toISOString(),
        endTime: new Date(end).toISOString(),
      },
    };
    return {
      request,
      list: { key: 'usage', columns: ['hourTime', 'publishCount', 'validationFailedCount'] },
      run: async (token) => {
        const result = await send(token, EVENT_DEFINITIONS.service, request);
        if (!result.ok) return result;
        return { ok: true, data: { usage: usageEntries(result.data) } };
      },
    };
  });
}

// Proto JSON sends int64 counts as strings and leaves out zero counts and empty lists.
function usageEntries(data: unknown): Record<string, unknown>[] {
  const { usage = [] } = requireRecord(data, 'Events usage response');
  if (!Array.isArray(usage)) throw new Error('Events usage response.usage must be an array.');
  return usage
    .map((entry) => {
      const record = requireRecord(entry, 'Events usage entry');
      return {
        hourTime: record.hourTime,
        publishCount: Number(record.publishCount ?? 0),
        validationFailedCount: Number(record.validationFailedCount ?? 0),
      };
    })
    .filter((entry) => entry.publishCount > 0 || entry.validationFailedCount > 0);
}
