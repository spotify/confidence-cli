import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { skillsBaseUrl } from '../../constants.js';
import { getConfigDir } from '../../system/config-dir.js';
import { SKILL_NAMES } from './const.js';

const SKILL_FILE = 'SKILL.md';

/** Path of a skill's SKILL.md inside a skills directory. */
export function skillFilePath(skillsDir: string, name: string): string {
  return join(skillsDir, name, SKILL_FILE);
}

export function getSkillsDir(): string {
  return join(getConfigDir(), 'skills');
}

export function hasSkills(): boolean {
  return SKILL_NAMES.some((name) => existsSync(skillFilePath(getSkillsDir(), name)));
}

export async function removeSkills(skillsDir: string): Promise<void> {
  await Promise.all(
    SKILL_NAMES.map((name) => rm(join(skillsDir, name), { recursive: true, force: true })),
  );
}

async function downloadSkill(skillsDir: string, name: string, force: boolean): Promise<void> {
  const destDir = join(skillsDir, name);
  const destFile = skillFilePath(skillsDir, name);
  if (existsSync(destFile) && !force) return;

  const res = await fetch(`${skillsBaseUrl()}/${name}/${SKILL_FILE}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  await mkdir(destDir, { recursive: true });
  await writeFile(destFile, await res.text(), 'utf-8');
}

/**
 * Downloads every skill and returns the ones that could not be downloaded. Throws only
 * when none could, so one unpublished or unreachable skill doesn't block the rest.
 */
export async function downloadSkills(skillsDir: string, force = false): Promise<string[]> {
  const results = await Promise.allSettled(
    SKILL_NAMES.map((name) => downloadSkill(skillsDir, name, force)),
  );

  const failed = SKILL_NAMES.filter((_, i) => results[i].status === 'rejected');
  if (failed.length === SKILL_NAMES.length) {
    throw new Error(`Could not download Confidence skills: ${failed.join(', ')}`);
  }
  return failed;
}
