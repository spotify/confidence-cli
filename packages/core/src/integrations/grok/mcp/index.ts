import type { McpConnectOpts } from '../../types.js';
import { store } from './store.js';

/** Writes the server straight into `~/.grok/config.toml`, in the shape `grok mcp add` writes. */
export function connectMcpServer(opts: McpConnectOpts): Promise<void> {
  return store.connect(opts);
}

export const detectMcpStatuses = store.detect;
export const disconnectMcpServer = store.disconnect;
