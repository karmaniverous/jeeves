/**
 * Tests for `planConsumer`: defaults fill only missing values, the
 * `$secrets` list, validation against the declared schema, notices for
 * undeclared fields, the no-change cases, a parent config that is missing or
 * unreadable, and the plugin-config ops, values and manifest fields.
 */

import { describe, expect, it } from 'vitest';

import { configValuePath } from '../configPatch.js';
import { compileDeclaration } from './consumerDeclaration.js';
import { ConsumerConfigError } from './consumerError.js';
import { type ConsumerTarget, planConsumer } from './consumerSlice.js';
import { parentConfigPath, type ParentSlice } from './parentConfig.js';

const ID = 'jeeves-alpha-openclaw';
const LABEL = '@karmaniverous/jeeves-alpha-openclaw@1.0.0';
const PATH = parentConfigPath('/cfg', 'server');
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
  it('fills defaults only where no value is set, falsy values included', () => {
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
  });

  it('deep-clones default values', () => {
    const t = target({
      schema: { type: 'object' },
      defaults: { opts: { list: [1] } },
    });
    const plan = planConsumer(t, ok(), generate);
    const written = plan.change?.next['opts'];
    expect(written).toEqual({ list: [1] });
    expect(written).not.toBe(t.compiled.declaration.defaults?.['opts']);
  });

  it('lists $secrets: existing string entries plus declared fields, sorted', () => {
    const plan = planConsumer(
      target(keyed),
      ok({ key: 'seed', $secrets: ['zeta', 3, 'alpha', 'key'] }),
      generate,
    );
    expect(plan.change?.next['$secrets']).toEqual(['alpha', 'key', 'zeta']);
  });

  it('replaces a $secrets value that is not a list', () => {
    const plan = planConsumer(
      target(keyed),
      ok({ key: 'seed', $secrets: 'key' }),
      generate,
    );
    expect(plan.change?.next['$secrets']).toEqual(['key']);
  });

  it('validates the slice without $secrets', () => {
    const plan = planConsumer(
      target({
        ...keyed,
        schema: { ...keyed.schema, additionalProperties: false },
      }),
      ok(),
      generate,
    );
    expect(plan.change?.next).toEqual({
      key: 'generated-seed',
      $secrets: ['key'],
    });
  });

  it('fails on an invalid slice, naming each field and the file', () => {
    const t = target({
      schema: {
        type: 'object',
        properties: {
          port: { type: 'integer' },
          opts: { type: 'object', properties: { name: { type: 'string' } } },
        },
      },
    });
    let error: unknown;
    try {
      planConsumer(t, ok({ port: 'x', opts: { name: 1 } }), generate);
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(ConsumerConfigError);
    const lines = String(error).split('\n');
    expect(lines[0]).toBe(
      `ConsumerConfigError: consumers.${ID} in ${PATH} does not match the schema ${LABEL} declares; nothing was written:`,
    );
    expect(lines.slice(1).map((l) => l.split(': ')[0])).toEqual([
      '  - port',
      '  - opts.name',
    ]);
  });

  it('labels a slice-level issue (slice)', () => {
    expect(() =>
      planConsumer(
        target({ schema: { type: 'object', additionalProperties: false } }),
        ok({ extra: 1 }),
        generate,
      ),
    ).toThrow(/\n {2}- \(slice\): /);
  });

  it('leaves undeclared fields in place with a notice', () => {
    const plan = planConsumer(
      target(keyed),
      ok({ key: 'seed', port: 1, old: true, $secrets: ['key'] }),
      generate,
    );
    expect(plan.notices).toEqual([
      `consumers.${ID}.old in ${PATH} is not declared by ${LABEL}; left in place.`,
    ]);
  });

  it('gives no notice when the schema declares no properties', () => {
    const plan = planConsumer(
      target({ schema: { type: 'object' } }),
      ok({ old: true }),
      generate,
    );
    expect(plan.notices).toEqual([]);
  });
});

describe('planConsumer (no change)', () => {
  it('writes nothing when the slice is already in step', () => {
    const plan = planConsumer(
      target(keyed, { pluginConfig: { pluginKey: 'seed' } }),
      ok({ key: 'seed', $secrets: ['key'] }),
      generate,
    );
    expect(plan.change).toBeUndefined();
    expect(plan.ops).toEqual([]);
    expect(plan.set).toEqual([]);
  });

  it('writes nothing on a first install with nothing to write', () => {
    const plan = planConsumer(
      target({ schema: { type: 'object' } }),
      ok(),
      generate,
    );
    expect(plan.change).toBeUndefined();
    expect(plan.manifestFields).toEqual([]);
  });

  it.each<[string, ParentSlice, string]>([
    [
      'missing',
      { kind: 'noFile' },
      `${PATH} not found; consumers.${ID} was not written.`,
    ],
    [
      'unreadable',
      { kind: 'unreadable', reason: 'is not valid JSON' },
      `${PATH} is not valid JSON; consumers.${ID} was not checked or written.`,
    ],
  ])('warns once when the parent config is %s', (_name, parent, warning) => {
    const plan = planConsumer(
      target({ schema: { type: 'object' }, defaults: { port: 1 } }),
      parent,
      generate,
    );
    expect(plan.warnings).toEqual([warning]);
    expect(plan.change).toBeUndefined();
  });

  it('only warns about the secret when the parent config is missing', () => {
    const plan = planConsumer(
      target(keyed, { pluginConfig: { pluginKey: 'seed' } }),
      { kind: 'noFile' },
      generate,
    );
    expect(plan.warnings).toHaveLength(1);
    expect(plan.warnings[0]).toContain(`${ID}.pluginKey was set`);
    expect(plan.change).toBeUndefined();
  });
});

describe('planConsumer (plugin config)', () => {
  it('plans a generated seed for both ends', () => {
    const plan = planConsumer(target(keyed), ok(), generate);
    expect(plan).toEqual({
      path: PATH,
      parent: 'server',
      change: {
        consumerId: ID,
        next: { key: 'generated-seed', $secrets: ['key'] },
      },
      set: ['key (secret)'],
      ops: [
        { path: configValuePath(ID, 'pluginKey'), value: 'generated-seed' },
      ],
      secrets: ['generated-seed'],
      values: [
        {
          pluginId: ID,
          key: 'pluginKey',
          value: 'generated-seed',
          source: 'generated',
          secret: true,
          write: true,
        },
      ],
      manifestFields: ['pluginKey'],
      warnings: [],
      notices: [],
    });
  });

  it('records the slice read as the expected one', () => {
    const plan = planConsumer(
      target(keyed, { explicit: { pluginKey: 'passed-seed' } }),
      ok({ port: 2 }),
      generate,
    );
    expect(plan.change).toEqual({
      consumerId: ID,
      expected: { port: 2 },
      next: { port: 2, key: 'passed-seed', $secrets: ['key'] },
    });
    expect(plan.values[0]?.source).toBe('file');
  });

  it.each([
    ['a non-string', 7],
    ['an empty string', ''],
  ])('treats %s plugin value as absent', (_name, value) => {
    const plan = planConsumer(
      target(keyed, { pluginConfig: { pluginKey: value } }),
      ok(),
      generate,
    );
    expect(plan.values[0]?.source).toBe('generated');
  });
});
