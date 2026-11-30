import { join } from 'node:path';
import { getSkillsDir } from './local.js';

export function skillPath(skillName: string): string {
  return join(getSkillsDir(), skillName, 'SKILL.md');
}

export function referenceInstruction(skillName: string): string {
  return `Read \`${skillPath(skillName)}\` as a **methodology reference**`;
}

export function followInstruction(skillName: string): string {
  return `Read \`${skillPath(skillName)}\` and follow the skill instructions`;
}
