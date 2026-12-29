/**
 * Signed links that earlier versions gave out: the values were computed
 * with the original `@karmaniverous/jeeves-server-core` code.
 */
import { describe, expect, it } from 'vitest';

import {
  computeInsiderKey,
  computeOutsiderKeyWithExpiry,
  computePathKey,
} from './crypto.js';

const KEY = 'test-api-key-12345';

describe('signed links', () => {
  it.each([
    [
      'a path',
      () => computePathKey(KEY, '/foo/bar'),
      '472ea1e2d5279dc4c890af12c5066fa6',
    ],
    [
      'an insider',
      () => computeInsiderKey(KEY),
      '355bee14c1157e323470b5eca15f93e2',
    ],
    [
      'a path with an expiry',
      () => computeOutsiderKeyWithExpiry(KEY, '/foo/bar', 1700000000000),
      'c0244090e57629bbe84a4e42d8c747d6',
    ],
  ])(
    'the key for %s stays the same',
    {
      meta: {
        harm: 'broken-upgrade',
        catches: 'Links that earlier versions signed stop working.',
      },
    },
    (_name, compute, key) => {
      expect(compute()).toBe(key);
    },
  );
});
