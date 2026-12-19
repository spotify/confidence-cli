import { describe, it, expect } from 'bun:test';
import { findSdk } from '@spotify-confidence/core';

describe('findSdk', () => {
  it('finds an SDK option by its id', () => {
    expect(findSdk('kotlin')?.label).toBe('Kotlin');
  });

  it.each([
    ['node', 'TypeScript'],
    ['nextjs', 'React'],
  ])('maps the detected %s framework to the %s SDK', (framework, label) => {
    expect(findSdk(framework)?.label).toBe(label);
  });
});
