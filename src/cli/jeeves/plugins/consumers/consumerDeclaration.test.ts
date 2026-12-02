/**
 * Tests for a consumer's `jeeves.consumerConfig` declaration: validation and
 * compilation (each malformed shape fails naming the package), and reading
 * it for an exact version with `npm view`.
 */

import { describe, expect, it } from 'vitest';

import { failed, fakeRunner, ok } from '../fakePorts.js';
import {
  compileDeclaration,
  readConsumerDeclaration,
} from './consumerDeclaration.js';
import { ConsumerConfigError } from './consumerError.js';

const LABEL = '@karmaniverous/jeeves-alpha-openclaw@1.2.3';

const valid = {
  parent: 'server',
  schema: {
    type: 'object',
    properties: { key: { type: 'string' }, port: { type: 'integer' } },
  },
  defaults: { port: 1 },
  secrets: { key: 'pluginKey' },
};

/** Catch what `fn` throws. */
function thrown(fn: () => unknown): unknown {
  try {
    fn();
  } catch (error) {
    return error;
  }
  return undefined;
}

describe('compileDeclaration', () => {
  it('validates a declaration and compiles its schema', () => {
    const { declaration, sliceSchema } = compileDeclaration(valid, LABEL);
    expect(declaration).toEqual(valid);
    expect(sliceSchema.safeParse({ key: 'k', port: 2 }).success).toBe(true);
    expect(sliceSchema.safeParse({ port: 'x' }).success).toBe(false);
  });

  it.each<[string, unknown]>([
    ['a missing parent', { schema: valid.schema }],
    ['a bad parent name', { ...valid, parent: 'Server' }],
    ['an unknown top-level key', { ...valid, extra: true }],
    [
      'a schema root that is not an object',
      { ...valid, schema: { type: 'string' } },
    ],
    [
      'an unsupported keyword',
      {
        ...valid,
        schema: { type: 'object', properties: { u: { format: 'uri' } } },
      },
    ],
    ['a non-object', 'server'],
  ])('rejects %s, naming the package', (_name, raw) => {
    const error = thrown(() => compileDeclaration(raw, LABEL));
    expect(error).toBeInstanceOf(ConsumerConfigError);
    expect(String(error)).toContain(
      `${LABEL}: package.json jeeves.consumerConfig is malformed`,
    );
  });

  // An open schema (no properties), so only the rule under test can fire.
  const open = { parent: 'server', schema: { type: 'object' } };

  it.each<[string, unknown, string]>([
    [
      '$secrets as a defaults field',
      { ...open, defaults: { $secrets: [] } },
      'Invalid key in record\n  → at defaults.$secrets',
    ],
    [
      '$secrets as a secrets field',
      { ...open, secrets: { $secrets: 'k' } },
      'Invalid key in record\n  → at secrets.$secrets',
    ],
    [
      'two secrets mapping to one plugin field',
      { ...open, secrets: { a: 'pluginKey', b: 'pluginKey' } },
      'Two secrets map to one plugin-config field',
    ],
  ])('rejects %s for that reason alone', (_name, raw, message) => {
    const error = thrown(() => compileDeclaration(raw, LABEL));
    expect(error).toBeInstanceOf(ConsumerConfigError);
    expect(String(error)).toContain(message);
  });

  it("rejects a schema z.fromJSONSchema can't compile", () => {
    const raw = {
      parent: 'server',
      schema: {
        type: 'object',
        properties: { k: { type: 'string', pattern: '(' } },
      },
    };
    const error = thrown(() => compileDeclaration(raw, LABEL));
    expect(error).toBeInstanceOf(ConsumerConfigError);
    expect(String(error)).toContain(
      `${LABEL}: package.json jeeves.consumerConfig.schema can't be compiled`,
    );
  });
});

describe('readConsumerDeclaration', () => {
  const PKG = '@karmaniverous/jeeves-alpha-openclaw';
  const VIEW = `npm view ${PKG}@1.2.3 jeeves.consumerConfig --json`;

  it('runs npm view for the exact version and field', async () => {
    const fake = fakeRunner({ [VIEW]: ok(JSON.stringify(valid)) });
    const compiled = await readConsumerDeclaration(fake.runner, PKG, '1.2.3');
    expect(fake.calls).toEqual([
      {
        command: 'npm',
        args: ['view', `${PKG}@1.2.3`, 'jeeves.consumerConfig', '--json'],
      },
    ]);
    expect(compiled?.declaration).toEqual(valid);
  });

  it('returns undefined when the version declares nothing', async () => {
    const fake = fakeRunner({ [VIEW]: ok(' \n') });
    await expect(
      readConsumerDeclaration(fake.runner, PKG, '1.2.3'),
    ).resolves.toBeUndefined();
  });

  it('throws on output that is not JSON', async () => {
    const fake = fakeRunner({ [VIEW]: ok('npm WARN something') });
    await expect(
      readConsumerDeclaration(fake.runner, PKG, '1.2.3'),
    ).rejects.toThrow(
      `Unexpected output for ${PKG}@1.2.3 jeeves.consumerConfig`,
    );
  });

  it('throws a ConsumerConfigError for a malformed declaration', async () => {
    const fake = fakeRunner({ [VIEW]: ok('{"parent":"server"}') });
    await expect(
      readConsumerDeclaration(fake.runner, PKG, '1.2.3'),
    ).rejects.toBeInstanceOf(ConsumerConfigError);
  });

  it('throws when npm fails', async () => {
    const fake = fakeRunner({ [VIEW]: failed('E404') });
    await expect(
      readConsumerDeclaration(fake.runner, PKG, '1.2.3'),
    ).rejects.toThrow(/npm view/);
  });
});
