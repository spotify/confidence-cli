import { execFile } from '../exec/exec.js';
import { extractVersionString } from '../utils/semver.js';
import type { CheckResult } from './check-result.js';

async function run(cmd: string, args: string[]): Promise<string> {
  const { stdout } = await execFile(cmd, args, { timeout: 5000 });
  return stdout.trim();
}

export async function checkNode(): Promise<CheckResult> {
  try {
    const version = await run('node', ['--version']);
    return { name: 'Node.js', found: true, version };
  } catch {
    return { name: 'Node.js', found: false };
  }
}

export async function checkGit(): Promise<CheckResult> {
  try {
    const version = await run('git', ['--version']);
    return { name: 'Git', found: true, version: extractVersionString(version) ?? version };
  } catch {
    return { name: 'Git', found: false };
  }
}

export async function runAllChecks(): Promise<CheckResult[]> {
  return Promise.all([checkNode(), checkGit()]);
}
