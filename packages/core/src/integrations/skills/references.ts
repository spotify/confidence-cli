import type { SkillName } from './const.js';
import { getSkillsDir, skillFilePath } from './local.js';

export function skillPath(skillName: SkillName): string {
  return skillFilePath(getSkillsDir(), skillName);
}

export function referenceInstruction(skillName: SkillName): string {
  return `Read \`${skillPath(skillName)}\` as a **methodology reference**`;
}

export function followInstruction(skillName: SkillName): string {
  return `Read \`${skillPath(skillName)}\` and follow the skill instructions`;
}
