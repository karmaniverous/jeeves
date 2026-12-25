import { describe, expect, it } from 'vitest';

import { importPath } from './packageInfo.js';

describe('packageInfo', () => {
  it('gives the import path of a code export', () => {
    expect(importPath('./catalog')).toBe('./dist/catalog/index.js');
  });

  it.each(['./markdown', './nope'])('throws for %s, which has no code', (s) => {
    expect(() => importPath(s)).toThrow(`${s} has no import path`);
  });
});
