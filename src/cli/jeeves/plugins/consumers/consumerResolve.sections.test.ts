/**
 * Tests for `resolveConsumerConfig` with `--plugin-config` consumer
 * sections: undeclared fields and secrets mapped to fields jeeves writes
 * fail; two consumers of one parent sharing a plugin-config field name keep
 * their own values and share one file write; warnings and notices are
 * passed through.
 */

import { describe, expect, it } from 'vitest';

import type { PluginConfigRequest } from '../pluginConfigResolve.js';
import { compileDeclaration } from './consumerDeclaration.js';
import { ConsumerConfigError } from './consumerError.js';
import {
  type ConsumerCandidate,
  resolveConsumerConfig,
} from './consumerResolve.js';
import { parentConfigPath } from './parentConfig.js';

const ALPHA = 'jeeves-alpha-openclaw';
const BETA = 'jeeves-beta-openclaw';
const PATH = parentConfigPath('/cfg', 'server');

/**
 * A candidate declaring the given secrets.
 *
 * @param pluginId - Plugin id.
 * @param secrets - Slice field to plugin-config field.
 * @returns The candidate.
 */
function candidate(
  pluginId: string,
  secrets?: Record<string, string>,
): ConsumerCandidate {
  return {
    pluginId,
    packageName: `@karmaniverous/${pluginId}`,
    version: '1.0.0',
    consumerConfig: compileDeclaration(
      {
        parent: 'server',
        schema: { type: 'object', properties: { key: { type: 'string' } } },
        ...(secrets ? { secrets } : {}),
      },
      'test',
    ),
  };
}

/**
 * A request reading the given parent config text.
 *
 * @param file - `--plugin-config` input.
 * @param text - Parent config content.
 * @returns The request.
 */
const request = (
  file: PluginConfigRequest['file'],
  text = '{"port":1}',
): PluginConfigRequest => ({
  options: {},
  file,
  inheritedConfigRoot: '/cfg',
  readTextFile: () => text,
  generateSecret: () => 'generated-seed',
});

/** Run a resolution and return what it throws. */
function thrown(fn: () => unknown): unknown {
  try {
    fn();
  } catch (error) {
    return error;
  }
  return undefined;
}

describe('resolveConsumerConfig (sections)', () => {
  it.each<[string, Record<string, string> | undefined, string]>([
    ['other secrets', { key: 'pluginKey' }, ' (declared: pluginKey).'],
    ['no secrets', undefined, ' declares no such secret field.'],
  ])(
    'fails for a section field the declaration does not name (%s)',
    (_name, secrets, tail) => {
      const error = thrown(() =>
        resolveConsumerConfig(
          [candidate(ALPHA, secrets)],
          {},
          undefined,
          request({ [ALPHA]: { otherKey: 'passed-seed' } }),
        ),
      );
      expect(error).toBeInstanceOf(ConsumerConfigError);
      expect(String(error)).toContain(`--plugin-config ${ALPHA}.otherKey: `);
      expect(String(error)).toContain(tail);
      expect(String(error)).not.toContain('passed-seed');
    },
  );

  it.each(['configRoot', 'apiUrl'])(
    'fails for a secret mapped to %s of a platform plugin',
    (field) => {
      const error = thrown(() =>
        resolveConsumerConfig(
          [candidate('jeeves-meta-openclaw', { key: field })],
          {},
          undefined,
          request({}),
        ),
      );
      expect(error).toBeInstanceOf(ConsumerConfigError);
      expect(String(error)).toContain(
        `maps to jeeves-meta-openclaw.${field}, which jeeves writes itself.`,
      );
    },
  );

  it('keeps two consumers sharing a field name apart, in one file write', () => {
    const out = resolveConsumerConfig(
      [
        candidate(ALPHA, { key: 'pluginKey' }),
        candidate(BETA, { key: 'pluginKey' }),
      ],
      {},
      undefined,
      request({
        [ALPHA]: { pluginKey: 'alpha-seed' },
        [BETA]: { pluginKey: 'beta-seed' },
      }),
    );
    expect(out.writes).toEqual([
      {
        path: PATH,
        parent: 'server',
        changes: [
          {
            consumerId: ALPHA,
            next: { key: 'alpha-seed', $secrets: ['key'] },
          },
          { consumerId: BETA, next: { key: 'beta-seed', $secrets: ['key'] } },
        ],
        set: [
          `consumers.${ALPHA}: key (secret)`,
          `consumers.${BETA}: key (secret)`,
        ],
      },
    ]);
    expect(out.ops).toEqual([
      {
        path: `plugins.entries.${ALPHA}.config.pluginKey`,
        value: 'alpha-seed',
      },
      { path: `plugins.entries.${BETA}.config.pluginKey`, value: 'beta-seed' },
    ]);
    expect(out.secrets).toEqual(['alpha-seed', 'beta-seed']);
    expect(out.checks).toEqual([
      { pluginId: ALPHA, fields: ['pluginKey'] },
      { pluginId: BETA, fields: ['pluginKey'] },
    ]);
  });

  it('names $secrets when only that list changes', () => {
    const out = resolveConsumerConfig(
      [candidate(ALPHA, { key: 'pluginKey' })],
      { entries: { [ALPHA]: { config: { pluginKey: 'seed' } } } },
      undefined,
      request({}, JSON.stringify({ consumers: { [ALPHA]: { key: 'seed' } } })),
    );
    expect(out.writes.map((w) => w.set)).toEqual([
      [`consumers.${ALPHA}: $secrets`],
    ]);
    expect(out.ops).toEqual([]);
  });

  it('passes warnings and notices through', () => {
    const out = resolveConsumerConfig(
      [candidate(ALPHA, { key: 'pluginKey' })],
      { entries: { [ALPHA]: { config: { pluginKey: 'seed' } } } },
      undefined,
      request(
        {},
        JSON.stringify({
          consumers: { [ALPHA]: { key: '${KEY}', old: 1 } },
        }),
      ),
    );
    expect(out.warnings).toHaveLength(1);
    expect(out.warnings[0]).toContain('is not a literal seed');
    expect(out.notices).toHaveLength(1);
    expect(out.notices[0]).toContain(`consumers.${ALPHA}.old`);
  });
});
