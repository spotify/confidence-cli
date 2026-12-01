import { tomlMcpStore } from '../../mcp/toml-store.js';
import { globalConfigPath, projectConfigPath } from '../paths.js';

export const store = tomlMcpStore({
  globalConfigPath,
  projectConfigPath,
  headersKey: 'http_headers',
});
