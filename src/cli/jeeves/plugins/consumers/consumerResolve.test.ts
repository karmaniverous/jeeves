/**
 * Tests for `resolveConsumerConfig`: plugins without a declaration (no read,
 * no write, the Q16 warning for jeeves-server-openclaw), the config root the
 * parent config is under, the plugin entry's current config, and the
 * resolution's ops, values and manifest checks.
 */

import { describe, expect, it, vi } from 'vitest';

import type {
  PluginConfigRequest,
  PluginConfigResolution,
} from '../pluginConfigResolve.js';
import { compileDeclaration } from './consumerDeclaration.js';
import { ConsumerConfigError } from './consumerError.js';
import {
  type ConsumerCandidate,
  resolveConsumerConfig,
} from './consumerResolve.js';
import { parentConfigPath } from './parentConfig.js';

const ALPHA = 'jeeves-alpha-openclaw';

const declaration = compileDeclaration(
  {
    parent: 'server',
    schema: { type: 'object', properties: { key: { type: 'string' } } },
    secrets: { key: 'pluginKey' },
  },
  'test',
);

/**
 * A candidate.
 *
 * @param pluginId - Plugin id.
 * @param declared - Whether it has the test declaration.
 * @returns The candidate.
 */
const candidate = (pluginId: string, declared = true): ConsumerCandidate => ({
  pluginId,
  packageName: `@karmaniverous/${pluginId}`,
  version: '1.0.0',
  ...(declared ? { consumerConfig: declaration } : {}),
});

/**
 * A request with inert ports.
 *
 * @param over - Overrides.
 * @returns The request.
 */
function request(over: Partial<PluginConfigRequest> = {}): PluginConfigRequest {
  return {
    options: {},
    file: {},
    inheritedConfigRoot: '/inherited',
    readTextFile: () => '{}',
    generateSecret: () => 'generated-seed',
    ...over,
  };
}

/** A base resolution with one configRoot row. */
const baseWith = (
  pluginId: string,
  value: unknown,
): PluginConfigResolution => ({
  ops: [],
  unknownPluginIds: [],
  values: [
    {
      pluginId,
      key: 'configRoot',
      value,
      source: 'option',
      secret: false,
      write: true,
    },
  ],
});

describe('resolveConsumerConfig (no declaration)', () => {
  it('reads no file and writes nothing', () => {
    const readTextFile = vi.fn(() => '{}');
    const out = resolveConsumerConfig(
      [candidate(ALPHA, false)],
      {},
      undefined,
      request({ readTextFile }),
    );
    expect(readTextFile).not.toHaveBeenCalled();
    expect(out).toEqual({
      writes: [],
      ops: [],
      secrets: [],
      values: [],
      checks: [],
      warnings: [],
      notices: [],
    });
  });

  it('warns that jeeves-server-openclaw before 3.17 keeps its key unmanaged', () => {
    const out = resolveConsumerConfig(
      [candidate('jeeves-server-openclaw', false)],
      {},
      undefined,
      request(),
    );
    expect(out.warnings).toHaveLength(1);
    expect(out.warnings[0]).toContain('declares no jeeves.consumerConfig');
    expect(out.warnings[0]).toContain('0.12 jeeves CLI');
    expect(out.writes).toEqual([]);
  });

  it('ignores a --plugin-config section for it, with a warning', () => {
    const out = resolveConsumerConfig(
      [candidate(ALPHA, false)],
      {},
      undefined,
      request({ file: { [ALPHA]: { pluginKey: 'passed-seed' } } }),
    );
    expect(out.warnings).toEqual([
      `--plugin-config ${ALPHA} was ignored: @karmaniverous/${ALPHA}@1.0.0 declares no jeeves.consumerConfig.`,
    ]);
    expect(out.ops).toEqual([]);
  });
});

describe('resolveConsumerConfig (config root)', () => {
  it.each<
    [
      string,
      PluginConfigResolution | undefined,
      Partial<PluginConfigRequest>,
      string,
    ]
  >([
    [
      'the base configRoot row',
      baseWith(ALPHA, '/base'),
      { options: { configRoot: '/opt' } },
      '/base',
    ],
    [
      '--config-root',
      baseWith('other', '/base'),
      { options: { configRoot: '/opt' }, file: { configRoot: '/file' } },
      '/opt',
    ],
    [
      'the --plugin-config file',
      baseWith(ALPHA, 7),
      { file: { configRoot: '/file' } },
      '/file',
    ],
    ['the inherited root', undefined, {}, '/inherited'],
  ])('uses %s', (_name, base, over, root) => {
    const readTextFile = vi.fn(() => '{}');
    resolveConsumerConfig(
      [candidate(ALPHA)],
      {},
      base,
      request({ ...over, readTextFile }),
    );
    expect(readTextFile).toHaveBeenCalledWith(parentConfigPath(root, 'server'));
  });

  it('fails when there is no config root', () => {
    const noRoot: PluginConfigRequest = {
      options: {},
      file: {},
      readTextFile: () => '{}',
      generateSecret: () => 'generated-seed',
    };
    expect(() =>
      resolveConsumerConfig([candidate(ALPHA)], {}, undefined, noRoot),
    ).toThrow(
      new ConsumerConfigError(
        `No config root for ${ALPHA}'s parent config: pass --config-root <path>.`,
      ),
    );
  });
});

describe('resolveConsumerConfig (plugin entry)', () => {
  it.each<[string, unknown, string]>([
    [
      'the entry config value',
      { config: { pluginKey: 'plugin-seed' } },
      'existing',
    ],
    ['an entry that is not an object', 'x', 'generated'],
    ['an entry config that is not an object', { config: 'x' }, 'generated'],
  ])('reads %s', (_name, entry, source) => {
    const out = resolveConsumerConfig(
      [candidate(ALPHA)],
      { entries: { [ALPHA]: entry } },
      undefined,
      request(),
    );
    expect(out.values.map((v) => v.source)).toEqual([source]);
  });

  it('collects ops, secrets, values and manifest checks', () => {
    const out = resolveConsumerConfig(
      [candidate(ALPHA)],
      {},
      undefined,
      request(),
    );
    expect(out.ops).toEqual([
      {
        path: `plugins.entries.${ALPHA}.config.pluginKey`,
        value: 'generated-seed',
      },
    ]);
    expect(out.secrets).toEqual(['generated-seed']);
    expect(out.values).toHaveLength(1);
    expect(out.checks).toEqual([{ pluginId: ALPHA, fields: ['pluginKey'] }]);
    expect(out.writes.map((w) => w.set)).toEqual([
      [`consumers.${ALPHA}: key (secret)`],
    ]);
  });

  it('plans no file write when the parent config is missing', () => {
    const out = resolveConsumerConfig(
      [candidate(ALPHA)],
      { entries: { [ALPHA]: { config: { pluginKey: 'plugin-seed' } } } },
      undefined,
      request({ readTextFile: () => undefined }),
    );
    expect(out.writes).toEqual([]);
    expect(out.ops).toEqual([]);
    expect(out.warnings).toHaveLength(1);
  });

  it('adds no manifest check for a declaration without secrets', () => {
    const plain = compileDeclaration(
      { parent: 'server', schema: { type: 'object' }, defaults: { port: 1 } },
      'test',
    );
    const out = resolveConsumerConfig(
      [{ ...candidate(ALPHA, false), consumerConfig: plain }],
      {},
      undefined,
      request(),
    );
    expect(out.checks).toEqual([]);
    expect(out.writes.map((w) => w.set)).toEqual([
      [`consumers.${ALPHA}: port (default)`],
    ]);
  });
});
