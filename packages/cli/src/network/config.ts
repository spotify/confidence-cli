import type { McpClientOptions, McpServerName } from '@spotify-confidence/core';
import { CLI_VERSION } from '@meta';

export function serverOpts(
  token: string,
  server: McpServerName = 'confidence-flags',
): McpClientOptions {
  return { server, token, clientVersion: CLI_VERSION };
}
