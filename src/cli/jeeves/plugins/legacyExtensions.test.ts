import { describe, expect, it } from 'vitest';

import {
  findLegacyExtension,
  legacyExtensionDir,
  type LegacyFs,
} from './legacyExtensions.js';

describe('findLegacyExtension', () => {
  const fake = (dirs: Record<string, string | undefined>): LegacyFs => ({
    isDirectory: (p) => p in dirs,
    readPackageName: (d) => dirs[d],
    removeDir: () => undefined,
  });
  const dir = legacyExtensionDir('/oc', 'jeeves-watcher-openclaw');
  const pkg = '@karmaniverous/jeeves-watcher-openclaw';

  it(
    'ignores a missing dir or a different package',
    {
      meta: {
        harm: 'data-loss',
        catches:
          'An install deletes an extension folder that belongs to another package.',
      },
    },
    () => {
      expect(
        findLegacyExtension(fake({}), '/oc', 'jeeves-watcher-openclaw', pkg),
      ).toBeUndefined();
      expect(
        findLegacyExtension(
          fake({ [dir]: 'someone-else' }),
          '/oc',
          'jeeves-watcher-openclaw',
          pkg,
        ),
      ).toBeUndefined();
    },
  );
});
