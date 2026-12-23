import { findSdk, needsNode } from '@spotify-confidence/core';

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

describe('needsNode', () => {
  it.each(['react', 'nextjs', 'node', 'typescript', 'javascript'])(
    'is true for %s',
    (framework) => {
      expect(needsNode(framework)).toBe(true);
    },
  );

  it.each(['go', 'python', 'java', 'kotlin', 'swift'])('is false for %s', (framework) => {
    expect(needsNode(framework)).toBe(false);
  });

  it.each([null, 'unrecognized'])('is true when the framework is %s', (framework) => {
    expect(needsNode(framework)).toBe(true);
  });
});
