import { describe, expect, it } from 'vitest';

import { isInstalledAt, type PluginInspectEntry } from './installedPlugins.js';

const PKG = '@karmaniverous/jeeves-meta-openclaw';
const ID = 'jeeves-meta-openclaw';

const entry = (
  install: PluginInspectEntry['install'],
  version?: string,
): PluginInspectEntry => ({
  plugin: { id: ID, ...(version ? { version } : {}) },
  ...(install ? { install } : {}),
});

describe('isInstalledAt', () => {
  it.each([
    [
      'npm record with resolved fields',
      entry(
        { source: 'npm', resolvedName: PKG, resolvedVersion: '1.0.0' },
        '1.0.0',
      ),
      true,
    ],
    [
      'path record',
      entry(
        { source: 'path', resolvedName: PKG, resolvedVersion: '1.0.0' },
        '1.0.0',
      ),
      false,
    ],
    [
      'older version',
      entry({ source: 'npm', resolvedName: PKG, resolvedVersion: '0.9.0' }),
      false,
    ],
    [
      'loaded version differs',
      entry(
        { source: 'npm', resolvedName: PKG, resolvedVersion: '1.0.0' },
        '0.9.0',
      ),
      false,
    ],
    [
      'other package',
      entry({ source: 'npm', resolvedName: '@x/y', resolvedVersion: '1.0.0' }),
      false,
    ],
  ])(
    '%s → %s',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'An update is skipped as already installed although another version or source is running.',
      },
    },
    (_label, e, expected) => {
      expect(isInstalledAt(e, PKG, '1.0.0')).toBe(expected);
    },
  );
});
