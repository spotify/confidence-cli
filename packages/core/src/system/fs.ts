import { readdirSync } from 'node:fs';
import { normalize } from 'node:path';

export function isDirectoryEmpty(dir: string): boolean {
  try {
    const entries = readdirSync(dir);
    const meaningful = entries.filter((e) => !e.startsWith('.'));
    return meaningful.length === 0;
  } catch {
    return false;
  }
}

export function resolveGitRoot(dir: string): string | null {
  try {
    const git = Bun.spawnSync(['git', 'rev-parse', '--show-toplevel'], {
      cwd: dir,
      stdin: 'ignore',
      stdout: 'pipe',
      stderr: 'ignore',
    });
    return git.success ? normalize(git.stdout.toString().trim()) : null;
  } catch {
    return null;
  }
}
