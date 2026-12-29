/**
 * Tests for `resolveConsumerConfig`: two consumers of one parent that share a
 * plugin-config field name keep their own values, and nothing is left out
 * without a word.
 */

import { describe, expect, it } from 'vitest';

import type { PluginConfigRequest } from '../pluginConfigResolve.js';
import { compileDeclaration } from './consumerDeclaration.js';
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

describe('resolveConsumerConfig (sections)', () => {
  it(
    'keeps two consumers sharing a field name apart, in one file write',
    {
      meta: {
        harm: 'access',
        catches:
          "One plugin is given another plugin's key, and with it the other's access.",
      },
    },
    () => {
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
        {
          path: `plugins.entries.${BETA}.config.pluginKey`,
          value: 'beta-seed',
        },
      ]);
      expect(out.secrets).toEqual(['alpha-seed', 'beta-seed']);
      expect(out.checks).toEqual([
        { pluginId: ALPHA, fields: ['pluginKey'] },
        { pluginId: BETA, fields: ['pluginKey'] },
      ]);
    },
  );

  it(
    'refuses a field the plugin does not declare',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'A key under a misspelled name is ignored, and another one is generated.',
      },
    },
    () => {
      expect(() =>
        resolveConsumerConfig(
          [candidate(ALPHA, { key: 'pluginKey' })],
          {},
          undefined,
          request({ [ALPHA]: { pluginkey: 'seed' } }),
        ),
      ).toThrow('declares no such secret field');
    },
  );

  it(
    'warns when the parent service has no config file',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          "The plugin's settings are not written because the parent service has no config, and nothing says so.",
      },
    },
    () => {
      const out = resolveConsumerConfig([candidate(ALPHA)], {}, undefined, {
        ...request({}),
        readTextFile: () => undefined,
      });
      expect(out.writes).toEqual([]);
      expect(out.warnings).toEqual([
        `${PATH} not found; consumers.${ALPHA} was not written.`,
      ]);
    },
  );
});
