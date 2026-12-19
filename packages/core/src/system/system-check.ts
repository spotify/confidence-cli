import { execFile } from '../exec/exec.js';
import { needsNode } from '../sdk/sdk-options.js';
import { extractVersionString } from '../utils/semver.js';
import type { CheckResult } from './check-result.js';
import { gitInstallHint } from './git-install-hint.js';

const GIT_PURPOSE =
  'Lets your coding agent track the changes it makes, and helps detect MCPs you already installed.';

async function run(cmd: string, args: string[]): Promise<string> {
  const { stdout } = await execFile(cmd, args, { timeout: 5000 });
  return stdout.trim();
}

async function checkNode(): Promise<CheckResult> {
  try {
    const version = await run('node', ['--version']);
    return { name: 'Node.js', found: true, version };
  } catch {
    return { name: 'Node.js', found: false };
  }
}

async function checkGit(): Promise<CheckResult> {
  const base = { name: 'Git', optional: true, purpose: GIT_PURPOSE };
  try {
    const version = await run('git', ['--version']);
    return { ...base, found: true, version: extractVersionString(version) ?? version };
  } catch {
    return { ...base, found: false, installHint: gitInstallHint() };
  }
}

export async function runAllChecks({ framework }: { framework?: string | null } = {}): Promise<
  CheckResult[]
> {
  return Promise.all([...(needsNode(framework) ? [checkNode()] : []), checkGit()]);
}
