import { arch, platform, version as nodeVersion } from 'node:process';

import { detectAgent } from './agent.js';
import { isCI } from './env.js';

export type ClientInfo = { name: string; version: string };

let client: ClientInfo = { name: 'confidence-core', version: '0.0.0' };

/** Names the program in the User-Agent of every Confidence API request. Call once, from the entry point. */
export function setClientInfo(info: ClientInfo): void {
  client = info;
}

/** For example `confidence-cli/2.0.1 (darwin; arm64) node/24.1.0 ci/false agent/claude-code`. */
export function userAgent(): string {
  const agent = detectAgent();
  return [
    `${client.name}/${client.version}`,
    `(${platform}; ${arch})`,
    `node/${nodeVersion.replace(/^v/u, '')}`,
    `ci/${isCI()}`,
    ...(agent ? [`agent/${agent}`] : []),
  ].join(' ');
}
