import { execFile } from '../../../exec/exec.js';
import type { McpConnectOpts } from '../../types.js';
import { store } from './store.js';

export function connectMcpServer(opts: McpConnectOpts): Promise<void> {
  return store.connect(opts, async (url) => {
    await execFile('codex', ['mcp', 'add', opts.serverName, '--url', url]);
  });
}

export const detectMcpStatuses = store.detect;
export const disconnectMcpServer = store.disconnect;
