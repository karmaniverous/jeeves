import { describe, expect, it } from 'vitest';

import type { PluginsConfig } from './configPatch.js';
import {
  type PluginConfigRequest,
  resolvePluginConfig,
} from './pluginConfigResolve.js';
import { S } from './workflowTestKit.js';

function request(over: Partial<PluginConfigRequest> = {}): PluginConfigRequest {
  return {
    options: {},
    file: {},
    readTextFile: () => undefined,
    generateSecret: () => {
      throw new Error('built-in plugin config never generates');
    },
    ...over,
  };
}

const withConfig = (config: Record<string, Record<string, unknown>>) =>
  ({
    entries: Object.fromEntries(
      Object.entries(config).map(([id, c]) => [
        id,
        { enabled: true, config: c },
      ]),
    ),
  }) satisfies PluginsConfig;

describe('resolvePluginConfig', () => {
  it(
    'never overwrites existing values that were not passed',
    {
      meta: {
        harm: 'data-loss',
        catches: "An update puts defaults over the user's own plugin settings.",
      },
    },
    () => {
      const plugins = withConfig({
        [S]: {
          configRoot: '/old',
          apiUrl: 'http://s:1',
        },
      });
      const res = resolvePluginConfig(
        plugins,
        [S],
        request({
          inheritedConfigRoot: '/inherited',
        }),
      );
      expect(res.ops).toEqual([]);
      expect(res.values.every((v) => v.source === 'existing')).toBe(true);
    },
  );

  it(
    'writes a value from the --plugin-config file over the existing one',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'A setting in the --plugin-config file is ignored, and the old one stays.',
      },
    },
    () => {
      const res = resolvePluginConfig(
        withConfig({ [S]: { configRoot: '/old', apiUrl: 'http://s:1' } }),
        [S],
        request({ file: { server: { apiUrl: 'http://s:2' } } }),
      );
      expect(res.ops).toEqual([
        { path: `plugins.entries.${S}.config.apiUrl`, value: 'http://s:2' },
      ]);
    },
  );
});
