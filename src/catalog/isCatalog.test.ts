import { describe, expect, it } from 'vitest';

import { isCatalog } from './isCatalog.js';

describe('isCatalog', () => {
  it.each([
    [{ entries: [] }, true],
    [{ entries: {} }, false],
    [{}, false],
    [null, false],
    ['catalog', false],
  ])('%j -> %s', (value, expected) => {
    expect(isCatalog(value)).toBe(expected);
  });
});
