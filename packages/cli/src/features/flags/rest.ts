import { requireString } from '@spotify-confidence/core';
import { checkResourceName, qualify, type ResourceType } from '@network/rest/index.js';
import { shortName } from './format.js';

export const FLAGS: ResourceType = {
  service: 'flags',
  collection: 'flags',
  idParam: 'flagId',
  listCommand: 'flags list',
  getCommand: (name) => `flags get ${shortName(name)}`,
};

export const SEGMENTS: ResourceType = { service: 'flags', collection: 'segments' };

export function flagName(argv: Record<string, unknown>): string {
  const name = qualify(FLAGS, requireString(argv['flag-key'], 'Flag key'));
  checkResourceName(name, FLAGS);
  return name;
}
