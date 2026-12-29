import { describe, expect, it } from 'vitest';

import { isLeftoverDisabledEntry } from './configPatch.js';

describe('isLeftoverDisabledEntry', () => {
  it.each([
    [{ enabled: false }, true],
    [{ enabled: true }, false],
    [{ enabled: false, config: {} }, false],
  ])(
    '%j → %s',
    {
      meta: {
        harm: 'data-loss',
        catches:
          'An uninstall deletes the entry of a plugin that still has settings.',
      },
    },
    (entry, expected) => {
      expect(isLeftoverDisabledEntry(entry)).toBe(expected);
    },
  );
});
