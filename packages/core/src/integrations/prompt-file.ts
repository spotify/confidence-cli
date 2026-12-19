import { lstatSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

// GUI launchers can exit before their agent opens the file. Keep each handoff independent.
export function writePromptFile(projectDir: string, name: string, text: string): string {
  const root = join(projectDir, '.confidence');
  try {
    mkdirSync(root, { recursive: true });
    if (!lstatSync(root).isDirectory()) throw new Error(`${root} is not a directory`);
    const dir = mkdtempSync(join(root, 'prompt-'));
    writeFileSync(join(dir, '.gitignore'), '*\n', { flag: 'wx' });
    writeFileSync(join(dir, `${name}.md`), text, { flag: 'wx', mode: 0o600 });
    return `.confidence/${basename(dir)}/${name}.md`;
  } catch (cause) {
    throw new Error(`Could not prepare prompt in ${root}: ${(cause as Error).message}`, { cause });
  }
}

export function followPromptFile(path: string): string {
  return `Read ${path} and follow the instructions in it.`;
}
