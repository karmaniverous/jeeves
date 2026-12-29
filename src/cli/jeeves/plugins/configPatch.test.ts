import { expect, it } from 'vitest';

import { isLeftoverDisabledEntry } from './configPatch.js';

it.each([{ enabled: true }, { enabled: false, config: {} }])(
  'does not take %j for the leftover of an uninstall',
  {
    meta: {
      harm: 'data-loss',
      catches:
        'An uninstall deletes the entry of a plugin that still has settings.',
    },
  },
  (entry) => {
    expect(isLeftoverDisabledEntry(entry)).toBe(false);
  },
);
