/**
 * Tests for `planConsumer` on an update (spec 5.8): a field the new
 * declaration no longer has is left in place with a notice and is not
 * validated, even when the new schema has `additionalProperties: false`;
 * the declared fields still are.
 */

import { describe, expect, it } from 'vitest';

import { compileDeclaration } from './consumerDeclaration.js';
import { ConsumerConfigError } from './consumerError.js';
import { planConsumer } from './consumerSlice.js';

const ID = 'jeeves-alpha-openclaw';
const LABEL = '@karmaniverous/jeeves-alpha-openclaw@2.0.0';

const strictV2 = compileDeclaration(
  {
    parent: 'server',
    schema: {
      type: 'object',
      properties: { key: { type: 'string' }, scope: { type: 'string' } },
      additionalProperties: false,
    },
    defaults: { scope: 'all' },
  },
  LABEL,
);

const plan = (slice: Record<string, unknown>) =>
  planConsumer(
    {
      pluginId: ID,
      label: LABEL,
      compiled: strictV2,
      configRoot: '/cfg',
      pluginConfig: {},
      explicit: {},
    },
    { kind: 'ok', slice },
    () => 'generated',
  );

describe('planConsumer (update, dropped fields)', () => {
  it('leaves a dropped field in place with a notice under additionalProperties: false (review 1)', () => {
    const result = plan({ key: 'k', legacy: 1, $secrets: ['key'] });
    expect(result.notices).toEqual([
      expect.stringContaining(`consumers.${ID}.legacy in `),
    ]);
    expect(result.change?.next).toEqual({
      key: 'k',
      legacy: 1,
      $secrets: ['key'],
      scope: 'all',
    });
  });

  it('treats a closed schema without properties as listing none (review 4)', () => {
    const closed = compileDeclaration(
      {
        parent: 'server',
        schema: { type: 'object', additionalProperties: false },
      },
      LABEL,
    );
    const result = planConsumer(
      {
        pluginId: ID,
        label: LABEL,
        compiled: closed,
        configRoot: '/cfg',
        pluginConfig: {},
        explicit: {},
      },
      { kind: 'ok', slice: { legacy: 1 } },
      () => 'generated',
    );
    expect(result.notices).toEqual([
      expect.stringContaining(`consumers.${ID}.legacy in `),
    ]);
    expect(result.change).toBeUndefined();
  });

  it('still validates the declared fields', () => {
    expect(() => plan({ key: 1, legacy: 1 })).toThrow(ConsumerConfigError);
  });
});
