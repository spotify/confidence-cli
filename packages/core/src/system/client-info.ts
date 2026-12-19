import { detectAgent } from './agent.js';
import { isCI, isInteractive } from './env.js';

export type ClientInfo = { name: string; version: string };

export type ClientContext = {
  client: string;
  client_version: string;
  platform: string;
  arch: string;
  bun_version: string;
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
    platform: process.platform,
    arch: process.arch,
    bun_version: Bun.version,
    ci: isCI(),
    interactive: isInteractive(),
    ...(agent ? { agent } : {}),
  };
}

/**
 * `ci/` and `agent/` say how the CLI is used, so they are only sent with telemetry consent.
 */
export function userAgent({ usage }: { usage: boolean }): string {
  const c = clientContext();
  return [
    `${c.client}/${c.client_version}`,
    `(${c.platform}; ${c.arch})`,
    `bun/${c.bun_version}`,
    ...(usage ? [`ci/${c.ci}`, ...(c.agent ? [`agent/${c.agent}`] : [])] : []),
  ].join(' ');
}
