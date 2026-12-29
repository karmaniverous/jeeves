import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  findLegacyExtension,
  legacyExtensionDir,
  type LegacyFs,
  resolveOpenClawConfigDir,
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

describe('resolveOpenClawConfigDir', () => {
  it.each([
    [{ OPENCLAW_STATE_DIR: '/srv/oc' }, '/srv/oc'],
    [{ OPENCLAW_CONFIG_PATH: '/etc/oc/openclaw.json' }, '/etc/oc'],
  ])(
    '%j -> %s',
    {
      meta: {
        harm: 'data-loss',
        catches:
          'With several OpenClaw installations an install deletes a plugin folder of the wrong one.',
      },
    },
    (env, dir) => {
      expect(resolveOpenClawConfigDir(env, '/home/u')).toBe(resolve(dir));
    },
  );
});
