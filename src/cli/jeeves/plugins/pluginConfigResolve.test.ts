import { describe, expect, it } from 'vitest';

import type { PluginsConfig } from './configPatch.js';
import {
  MissingPluginConfigError,
  type PluginConfigRequest,
  resolvePluginConfig,
} from './pluginConfigResolve.js';
import { M, R, S, W } from './workflowTestKit.js';

const ALL = [R, W, S, M];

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

const valueOf = (
  res: ReturnType<typeof resolvePluginConfig>,
  id: string,
  key: string,
) => res.values.find((v) => v.pluginId === id && v.key === key);

describe('resolvePluginConfig', () => {
  it('fills a fresh box: shared configRoot and default apiUrls (no pluginKey: consumer config)', () => {
    const res = resolvePluginConfig(
      {},
      ALL,
      request({ options: { configRoot: '/srv/cfg' } }),
    );
    expect(res.ops).toEqual([
      { path: `plugins.entries.${R}.config.configRoot`, value: '/srv/cfg' },
      {
        path: `plugins.entries.${R}.config.apiUrl`,
        value: 'http://127.0.0.1:1937',
      },
      { path: `plugins.entries.${W}.config.configRoot`, value: '/srv/cfg' },
      {
        path: `plugins.entries.${W}.config.apiUrl`,
        value: 'http://127.0.0.1:1936',
      },
      { path: `plugins.entries.${S}.config.configRoot`, value: '/srv/cfg' },
      {
        path: `plugins.entries.${S}.config.apiUrl`,
        value: 'http://127.0.0.1:1934',
      },
      { path: `plugins.entries.${M}.config.configRoot`, value: '/srv/cfg' },
      {
        path: `plugins.entries.${M}.config.apiUrl`,
        value: 'http://127.0.0.1:1938',
      },
    ]);
    expect(res.values.every((v) => !v.secret)).toBe(true);
  });

  it.each([
    [
      'option wins over everything',
      { apiUrl: 'http://opt:1' },
      { apiUrl: 'http://file:1' },
      'http://old:1',
      'http://opt:1',
      'option',
      true,
    ],
    [
      'file wins over existing',
      undefined,
      { apiUrl: 'http://file:1' },
      'http://old:1',
      'http://file:1',
      'file',
      true,
    ],
    [
      'existing wins over default',
      undefined,
      undefined,
      'http://old:1',
      'http://old:1',
      'existing',
      false,
    ],
    [
      'default when nothing else',
      undefined,
      undefined,
      undefined,
      'http://127.0.0.1:1936',
      'default',
      true,
    ],
    [
      'explicit equal to existing is not rewritten',
      { apiUrl: 'http://old:1' },
      undefined,
      'http://old:1',
      'http://old:1',
      'option',
      false,
    ],
  ] as const)('%s', (_l, opt, file, existing, value, source, write) => {
    const res = resolvePluginConfig(
      withConfig({
        [W]: { configRoot: '/c', ...(existing ? { apiUrl: existing } : {}) },
      }),
      [W],
      request({
        options: opt ? { watcher: opt } : {},
        file: file ? { watcher: file } : {},
      }),
    );
    expect(valueOf(res, W, 'apiUrl')).toMatchObject({ value, source, write });
    expect(res.ops.some((o) => o.path.endsWith('.apiUrl'))).toBe(write);
  });

  it('never overwrites existing values that were not passed', () => {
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
  });

  it('--config-root overwrites an existing configRoot', () => {
    const res = resolvePluginConfig(
      withConfig({ [R]: { configRoot: '/old', apiUrl: 'http://r:1' } }),
      [R],
      request({ options: { configRoot: '/new' } }),
    );
    expect(res.ops).toEqual([
      { path: `plugins.entries.${R}.config.configRoot`, value: '/new' },
    ]);
  });

  it('uses the inherited configRoot (env / jeeves.config.json) as a default', () => {
    const res = resolvePluginConfig(
      {},
      [M],
      request({ inheritedConfigRoot: '/env' }),
    );
    expect(valueOf(res, M, 'configRoot')).toMatchObject({
      value: '/env',
      source: 'jeeves config root',
      write: true,
    });
  });

  it('fails with every missing required option before returning anything', () => {
    let error: unknown;
    try {
      resolvePluginConfig(
        withConfig({ [W]: { configRoot: '/w' } }),
        ALL,
        request(),
      );
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(MissingPluginConfigError);
    const err = error as MissingPluginConfigError;
    expect(err.missing.map((m) => m.pluginId)).toEqual([R, S, M]);
    expect(err.message).toContain(
      `--config-root <value>: configRoot for ${R}, ${S}, ${M}`,
    );
  });

  it('leaves plugins without a known schema untouched', () => {
    const res = resolvePluginConfig(
      {},
      ['jeeves-future-openclaw'],
      request({ options: { configRoot: '/c' } }),
    );
    expect(res.ops).toEqual([]);
    expect(res.unknownPluginIds).toEqual(['jeeves-future-openclaw']);
  });
});
