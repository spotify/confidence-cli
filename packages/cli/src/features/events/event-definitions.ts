import type { JsonObject } from '@spotify-confidence/shared-kernel';
import { requireString } from '@spotify-confidence/core';
import {
  checkResourceName,
  createOperation,
  getOperation,
  listOperation,
  listOptions,
  qualify,
  runRestOperation,
} from '@network/rest/index.js';
import { resolveInput } from '@input/index.js';
import { validateRange } from '@utils/index.js';
import {
  deleteEventOperation,
  EVENT_DEFINITIONS,
  eventUsageOperation,
  updateEventOperation,
} from './api.js';
import { parseFieldArg } from './field-spec.js';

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
  await runRestOperation(argv, () => listOperation(EVENT_DEFINITIONS, listOptions(argv)));
}

export async function getEvent(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => getOperation(EVENT_DEFINITIONS, eventName(argv)));
}

export async function createEvent(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => {
    const id = requireString(argv.name, '--name');
    checkResourceName(qualify(EVENT_DEFINITIONS, id), EVENT_DEFINITIONS);
    const schema = resolveInput<JsonObject>(argv, () => fieldSchema(argv));
    if (Object.keys(schema).length === 0) {
      throw new Error('Provide at least one --field or --from-file.');
    }
    return createOperation(EVENT_DEFINITIONS, { schema }, { id });
  });
}

export async function updateEvent(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => {
    const name = eventName(argv);
    const added = fieldSchema(argv);
    if (Object.keys(added).length === 0) throw new Error('Provide at least one --field to add.');
    return updateEventOperation(name, added);
  });
}

export async function deleteEvent(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => deleteEventOperation(eventName(argv)));
}

export async function eventUsage(argv: Record<string, unknown>): Promise<void> {
  await runRestOperation(argv, () => {
    const name = eventName(argv);
    validateRange(argv.days, '--days', 1, 7);
    return eventUsageOperation(name, argv.days as number);
  });
}
