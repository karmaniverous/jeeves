/**
 * `fileSource` and `packageSource`: plain frozen data, validated, no I/O.
 *
 * @module
 */

import { describe, expect, it, vi } from 'vitest';

vi.mock('node:fs', () => {
  throw new Error('the factories must not load node:fs');
});
vi.mock('node:fs/promises', () => {
  throw new Error('the factories must not load node:fs/promises');
});

const { fileSource, packageSource } = await import('./sources.js');

describe('source factories', () => {
  it('describe parts as frozen plain data', () => {
    const file = fileSource('content/a.md', { select: { heading: 'A' } });
    expect(file).toEqual({
      kind: 'file',
      path: 'content/a.md',
      select: { heading: 'A' },
    });
    expect(Object.isFrozen(file)).toBe(true);
    expect(Object.isFrozen(file.select)).toBe(true);
    const pkg = packageSource('@scope/skills', 'intro', {
      scope: 'global',
      onMissing: 'fallback',
      fallback: 'F',
    });
    expect(pkg).toEqual({
      kind: 'package',
      package: '@scope/skills',
      ref: 'intro',
      scope: 'global',
      onMissing: 'fallback',
      fallback: 'F',
    });
    expect(Object.isFrozen(pkg)).toBe(true);
    expect(JSON.parse(JSON.stringify(pkg))).toEqual(pkg);
    expect(packageSource('plain', 'x.md')).toEqual({
      kind: 'package',
      package: 'plain',
      ref: 'x.md',
    });
  });

  it('copy their options', () => {
    const select = { heading: 'A' };
    const part = fileSource('a.md', { select });
    select.heading = 'B';
    expect(part.select?.heading).toBe('A');
  });

  it.each([
    ['an empty path', () => fileSource(''), /fileSource: path:/],
    [
      'an empty heading',
      () => fileSource('a', { select: { heading: '' } }),
      /select\.heading/,
    ],
    [
      'fallback without the mode',
      () => fileSource('a', { fallback: 'F' }),
      /fallback is required/,
    ],
    [
      'the mode without fallback',
      () => fileSource('a', { onMissing: 'fallback' }),
      /fallback is required/,
    ],
    [
      'an unknown mode',
      () => fileSource('a', { onMissing: 'skip' as 'omit' }),
      /onMissing/,
    ],
    [
      'an unknown option',
      () => fileSource('a', { scope: 'global' } as object),
      /fileSource/,
    ],
    [
      'a package path',
      () => packageSource('../x', 'a'),
      /package: not an npm package name/,
    ],
    [
      'an absolute package',
      () => packageSource('/x', 'a'),
      /not an npm package name/,
    ],
    [
      'an upper-case package',
      () => packageSource('X', 'a'),
      /not an npm package name/,
    ],
    [
      'a scope without a name',
      () => packageSource('@x', 'a'),
      /not an npm package name/,
    ],
    ['an empty ref', () => packageSource('x', ''), /packageSource: ref:/],
    [
      'an unknown scope',
      () => packageSource('x', 'a', { scope: 'npm' as 'global' }),
      /scope/,
    ],
  ])('reject %s', (_, make, message) => {
    expect(make).toThrow(TypeError);
    expect(make).toThrow(message);
  });
});
