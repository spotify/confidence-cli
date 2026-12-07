export { getConfigDir } from './config-dir.js';
export { detectAgent } from './agent.js';
export {
  clientContext,
  setClientInfo,
  userAgent,
  type ClientContext,
  type ClientInfo,
} from './client-info.js';
export { env, isDebug, isInteractive, setDebug } from './env.js';
export { isDirectoryEmpty } from './fs.js';
export type { CheckResult } from './check-result.js';
export { runAllChecks } from './system-check.js';
