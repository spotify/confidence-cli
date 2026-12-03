import type { JsonObject } from '@spotify-confidence/shared-kernel';
import { isRecord, requireRecord } from '@spotify-confidence/core';
import {
  checkHint,
  getResource,
  readResource,
  renderList,
  send,
  sendOnce,
  type ResourceType,
  type RestCall,
  type RestOperation,
} from '@network/rest/index.js';

const DAY_MS = 24 * 60 * 60 * 1000;
// The service rejects a start more than 7 days before its own clock, which runs ahead of ours
// by the time the request arrives.
const CLOCK_MARGIN_MS = 60 * 1000;

export const EVENT_DEFINITIONS: ResourceType = {
  service: 'events',
  collection: 'eventDefinitions',
  idParam: 'eventDefinitionId',
  listCommand: 'events list',
  getCommand: (name) => `events get ${name}`,
};

/** Adds fields to an event definition's schema, keeping the fields it already has. */
export function updateEventOperation(name: string, added: JsonObject): RestOperation {
  const request: RestCall = {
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
          check: checkHint(EVENT_DEFINITIONS, name),
        },
      );
    },
  };
}

export function deleteEventOperation(name: string): RestOperation {
  const request: RestCall = { method: 'DELETE', path: `/v1/${name}` };
  return {
    request,
    confirm: `Delete event definition "${name}"? This cannot be undone.`,
    run: (token) =>
      sendOnce(token, EVENT_DEFINITIONS.service, request, {
        read: () => ({ name, deleted: true }),
        check: checkHint(EVENT_DEFINITIONS, name),
      }),
  };
}

/** Hourly publish and validation-failure counts for the last `days` days. */
export function eventUsageOperation(name: string, days: number): RestOperation {
  const end = Date.now();
  const request: RestCall = {
    method: 'POST',
    path: `/v1/${name}/usage:query`,
    body: {
      startTime: new Date(end - days * DAY_MS + CLOCK_MARGIN_MS).toISOString(),
      endTime: new Date(end).toISOString(),
    },
  };
  return {
    request,
    render: renderList('usage', ['hourTime', 'publishCount', 'validationFailedCount']),
    run: async (token) => {
      const result = await send(token, EVENT_DEFINITIONS.service, request);
      if (!result.ok) return result;
      return { ok: true, data: { usage: usageEntries(result.data) } };
    },
  };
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
