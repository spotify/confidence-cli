import { describe, it, expect } from 'bun:test';
import { join, sep } from 'node:path';
import { getIntegration, referenceInstruction, followInstruction } from '@spotify-confidence/core';
import type { IdeId } from '@spotify-confidence/shared-kernel';

describe('skillInvocation', () => {
  it.each<{ ide: IdeId; expected: string }>([
    { ide: 'claude', expected: '/confidence:analyze-project' },
    { ide: 'codex', expected: '$analyze-project' },
    { ide: 'cursor', expected: '/analyze-project' },
  ])('returns $expected for $ide', ({ ide, expected }) => {
    const sut = getIntegration(ide).skillInvocation('analyze-project');
    expect(sut).toBe(expected);
  });
});

describe('referenceInstruction', () => {
  it('produces a read instruction with methodology reference', () => {
    const sut = referenceInstruction('analyze-project');
    expect(sut).toContain(join('analyze-project', 'SKILL.md'));
    expect(sut).toContain(`${sep}skills${sep}`);
    expect(sut).toMatch(/^Read `/);
    expect(sut).toContain('as a **methodology reference**');
  });
});

describe('followInstruction', () => {
  it('produces a read instruction that tells the agent to follow the skill', () => {
    const sut = followInstruction('migrate-statsig');
    expect(sut).toContain(join('migrate-statsig', 'SKILL.md'));
    expect(sut).toContain(`${sep}skills${sep}`);
    expect(sut).toMatch(/^Read `/);
    expect(sut).toContain('follow the skill instructions');
    expect(sut).not.toContain('methodology reference');
  });
});
