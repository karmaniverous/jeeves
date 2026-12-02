import { describe, expect, it } from 'vitest';

import { importPath, pkg } from './packageInfo.js';

describe('packageInfo', () => {
  it('reads this package', () => {
    expect(pkg.name).toBe('@karmaniverous/jeeves');
    expect(pkg.jeeves.content).toHaveProperty('destructiveConfirmation');
  });

  it('gives the import path of a code export', () => {
    expect(importPath('./catalog')).toBe('./dist/catalog/index.js');
  });

  it.each(['./markdown', './nope'])('throws for %s, which has no code', (s) => {
    expect(() => importPath(s)).toThrow(`${s} has no import path`);
  });
});
