import { join } from 'node:path';
import type { SkillName } from './const.js';
import { getSkillsDir } from './local.js';

export function skillPath(skillName: SkillName): string {
  return join(getSkillsDir(), skillName, 'SKILL.md');
}

export function referenceInstruction(skillName: SkillName): string {
  return `Read \`${skillPath(skillName)}\` as a **methodology reference**`;
}

export function followInstruction(skillName: SkillName): string {
  return `Read \`${skillPath(skillName)}\` and follow the skill instructions`;
}
