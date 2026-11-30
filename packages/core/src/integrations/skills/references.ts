import { join } from 'node:path';
import type { IdeId } from '@spotify-confidence/shared-kernel';
import { getIntegration } from '../registry.js';
import { getSkillsDir } from './local.js';

export function skillInvocation(skillName: string, ide: IdeId): string {
  return getIntegration(ide).skillInvocation(skillName);
}

export function skillPath(skillName: string): string {
  return join(getSkillsDir(), skillName, 'SKILL.md');
}

export function referenceInstruction(skillName: string): string {
  return `Read \`${skillPath(skillName)}\` as a **methodology reference**`;
}

export function followInstruction(skillName: string): string {
  return `Read \`${skillPath(skillName)}\` and follow the skill instructions`;
}
