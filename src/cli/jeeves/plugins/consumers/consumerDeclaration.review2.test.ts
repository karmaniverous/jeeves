/**
 * Tests for the declaration rules review 2 found missing: `enum` with
 * `const`, a schema `default` hiding a `required` field, installer-managed
 * fields (`defaults`, `secrets`) outside `properties`, and `required` names
 * that only exist on the prototype.
 */

import { describe, expect, it } from 'vitest';

import { compileDeclaration } from './consumerDeclaration.js';
import { ConsumerConfigError } from './consumerError.js';
import { planConsumer } from './consumerSlice.js';
import { sliceJsonSchemaSchema } from './sliceSchema.js';

const ID = 'jeeves-alpha-openclaw';
const LABEL = '@karmaniverous/jeeves-alpha-openclaw@1.0.0';

const messages = (schema: unknown): string[] => {
  const parsed = sliceJsonSchemaSchema.safeParse(schema);
  return parsed.success ? [] : parsed.error.issues.map((i) => i.message);
};

const plan = (raw: Record<string, unknown>, slice: Record<string, unknown>) =>
  planConsumer(
    {
      pluginId: ID,
      label: LABEL,
      compiled: compileDeclaration({ parent: 'server', ...raw }, LABEL),
      configRoot: '/cfg',
      pluginConfig: { pluginKey: 'pk' },
      explicit: {},
    },
    { kind: 'ok', slice },
    () => 'generated',
  );

describe('declaration rules (review 2)', () => {
  it('refuses enum and const together', () => {
    expect(messages({ enum: ['a', 'b'], const: 'b' })).toContain(
      "enum and const can't be combined",
    );
  });

  it('refuses a required name that only exists on the prototype', () => {
    expect(
      messages({ type: 'object', required: ['toString'], properties: {} }),
    ).toContain('required field "toString" is not in properties');
  });

  it('enforces required even when the property has a schema default', () => {
    const raw = {
      schema: {
        type: 'object',
        required: ['mode'],
        properties: { mode: { type: 'string', default: 'a' } },
      },
    };
    expect(() => plan(raw, { other: 1 })).toThrow(ConsumerConfigError);
    expect(plan(raw, { mode: 'b' }).change).toBeUndefined();
  });

  it('enforces required inside array items with a schema default, too', () => {
    const raw = {
      schema: {
        type: 'object',
        properties: {
          routes: {
            type: 'array',
            items: {
              type: 'object',
              required: ['path'],
              properties: { path: { type: 'string', default: '/' } },
            },
          },
        },
      },
    };
    expect(() => plan(raw, { routes: [{}] })).toThrow(ConsumerConfigError);
  });

  it.each([
    ['a defaults key', { defaults: { extra: 1 } }, 'defaults.extra'],
    ['a secrets key', { secrets: { extra: 'pluginKey' } }, 'secrets.extra'],
  ])('refuses %s missing from the schema properties', (_name, over, field) => {
    const run = () =>
      compileDeclaration(
        {
          parent: 'server',
          schema: { type: 'object', properties: { key: { type: 'string' } } },
          ...over,
        },
        LABEL,
      );
    expect(run).toThrow(ConsumerConfigError);
    expect(run).toThrow(`${field} is not in schema.properties`);
  });

  it('treats a closed schema without properties as listing none (review 3)', () => {
    expect(() =>
      compileDeclaration(
        {
          parent: 'server',
          schema: { type: 'object', additionalProperties: false },
          secrets: { key: 'pluginKey' },
        },
        LABEL,
      ),
    ).toThrow('secrets.key is not in schema.properties');
  });

  it('allows defaults and secrets anywhere when the schema lists no properties', () => {
    expect(() =>
      compileDeclaration(
        {
          parent: 'server',
          schema: { type: 'object' },
          defaults: { extra: 1 },
          secrets: { key: 'pluginKey' },
        },
        LABEL,
      ),
    ).not.toThrow();
  });

  it('gives no dropped-field notice for a managed field', () => {
    const result = plan(
      {
        schema: { type: 'object', properties: { key: { type: 'string' } } },
        secrets: { key: 'pluginKey' },
      },
      { key: 'pk', $secrets: ['key'] },
    );
    expect(result.notices).toEqual([]);
  });

  it('does not treat a prototype name as a declared property', () => {
    const result = plan(
      { schema: { type: 'object', properties: { key: { type: 'string' } } } },
      { constructor: 'x' },
    );
    expect(result.notices).toEqual([
      expect.stringContaining(`consumers.${ID}.constructor in `),
    ]);
  });
});
