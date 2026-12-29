import { describe, expect, it } from 'vitest';

import { checkInstalled } from './pluginVerify.js';

const ID = 'jeeves-watcher-openclaw';

describe('checkInstalled', () => {
  const list = (entry: Record<string, unknown>) => ({
    plugins: [{ id: 'other' }, { id: ID, ...entry }],
  });

  it.each([
    [
      { version: '0.9.0', enabled: true },
      { ok: false, observed: 'installed at 0.9.0, expected 1.0.0' },
    ],
    [
      { version: '1.0.0', enabled: false, status: 'error' },
      {
        ok: false,
        observed: 'installed at 1.0.0 but not enabled (status: error)',
      },
    ],
  ])(
    '%j -> %j',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'An install that lost its connection counts as done although the old version, or a disabled one, is there.',
      },
    },
    (entry, expected) => {
      expect(checkInstalled(list(entry), ID, '1.0.0')).toEqual(expected);
    },
  );
});
