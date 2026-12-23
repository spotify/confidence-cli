import { arch, platform, versions } from 'node:process';
import { detectAgent } from './agent.js';
import { isCI, isInteractive } from './env.js';

export type ClientInfo = { name: string; version: string };

export type ClientContext = {
  client: string;
  client_version: string;
  platform: string;
  arch: string;
  node_version: string;
  ci: boolean;
  interactive: boolean;
  agent?: string;
};

let client: ClientInfo = { name: 'confidence-core', version: '0.0.0' };

/** Names the program in every request and telemetry event. Call once, from the entry point. */
export function setClientInfo(info: ClientInfo): void {
  client = info;
}

/** The program, the machine it runs on, and the coding agent that runs it, if any. */
export function clientContext(): ClientContext {
  const agent = detectAgent();
  return {
    client: client.name,
    client_version: client.version,
    platform,
    arch,
    node_version: versions.node,
    ci: isCI(),
    interactive: isInteractive(),
    ...(agent ? { agent } : {}),
  };
}

/**
 * For example `confidence-cli/2.0.1 (darwin; arm64) node/24.1.0 ci/false agent/claude-code`.
 * `ci/` and `agent/` say how the CLI is used, so they are only sent with telemetry consent.
 */
export function userAgent({ usage }: { usage: boolean }): string {
  const c = clientContext();
  return [
    `${c.client}/${c.client_version}`,
    `(${c.platform}; ${c.arch})`,
    `node/${c.node_version}`,
    ...(usage ? [`ci/${c.ci}`, ...(c.agent ? [`agent/${c.agent}`] : [])] : []),
  ].join(' ');
}
