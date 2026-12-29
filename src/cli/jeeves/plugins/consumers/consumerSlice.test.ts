/**
 * Tests for `planConsumer`: defaults fill only missing values, and the
 * `$secrets` list.
 */

import { describe, expect, it } from 'vitest';

import { compileDeclaration } from './consumerDeclaration.js';
import { type ConsumerTarget, planConsumer } from './consumerSlice.js';
import { type ParentSlice } from './parentConfig.js';

const ID = 'jeeves-alpha-openclaw';
const LABEL = '@karmaniverous/jeeves-alpha-openclaw@1.0.0';
const generate = () => 'generated-seed';

/**
 * A target for a declaration.
 *
 * @param raw - Raw `jeeves.consumerConfig`.
 * @param over - Target overrides.
 * @returns The target.
 */
function target(
  raw: Record<string, unknown>,
  over: Partial<ConsumerTarget> = {},
): ConsumerTarget {
  return {
    pluginId: ID,
    label: LABEL,
    compiled: compileDeclaration({ parent: 'server', ...raw }, LABEL),
    configRoot: '/cfg',
    pluginConfig: {},
    explicit: {},
    ...over,
  };
}

const ok = (slice?: Record<string, unknown>): ParentSlice =>
  slice ? { kind: 'ok', slice } : { kind: 'ok' };

const keyed = {
  schema: {
    type: 'object',
    properties: { key: { type: 'string' }, port: { type: 'integer' } },
  },
  secrets: { key: 'pluginKey' },
};

describe('planConsumer (slice)', () => {
  it(
    'fills defaults only where no value is set, falsy values included',
    {
      meta: {
        harm: 'data-loss',
        catches:
          'An update puts defaults over settings that were turned off or left empty on purpose.',
      },
    },
    () => {
      const plan = planConsumer(
        target({
          schema: { type: 'object' },
          defaults: { count: 5, flag: true, name: 'n', nil: 1, mode: 'fast' },
        }),
        ok({ count: 0, flag: false, name: '', nil: null }),
        generate,
      );
      expect(plan.change?.next).toEqual({
        count: 0,
        flag: false,
        name: '',
        nil: null,
        mode: 'fast',
      });
      expect(plan.set).toEqual(['mode (default)']);
    },
  );

  it(
    'lists $secrets: existing string entries plus declared fields, sorted',
    {
      meta: {
        harm: 'secrets',
        catches:
          'The key that the install writes is not listed as secret, so GET /config shows it.',
      },
    },
    () => {
      const plan = planConsumer(
        target(keyed),
        ok({ key: 'seed', $secrets: ['zeta', 3, 'alpha', 'key'] }),
        generate,
      );
      expect(plan.change?.next.$secrets).toEqual(['alpha', 'key', 'zeta']);
    },
  );
});
