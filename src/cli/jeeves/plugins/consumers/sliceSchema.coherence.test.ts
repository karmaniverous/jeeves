/**
 * Tests for the slice schema subset's coherence rules: a constraint Zod
 * 4.6.7's `z.fromJSONSchema` would silently drop is refused instead (a
 * type-specific keyword without its `type`, `minItems`/`maxItems` without
 * `items`, `enum`/`const` beside other constraints or with values of another
 * type, a `required` field missing from `properties`).
 */

import { describe, expect, it } from 'vitest';

import { compileSliceSchema, sliceJsonSchemaSchema } from './sliceSchema.js';

/** The issue messages the subset schema reports for a schema. */
const messages = (schema: unknown): string[] => {
  const parsed = sliceJsonSchemaSchema.safeParse(schema);
  return parsed.success ? [] : parsed.error.issues.map((i) => i.message);
};

describe('keywords need the matching type (Zod drops them otherwise)', () => {
  it.each([
    [
      'pattern without type',
      { pattern: '^a$' },
      'pattern needs type "string" beside it',
    ],
    [
      'minLength on a number',
      { type: 'number', minLength: 2 },
      'minLength needs type "string" beside it',
    ],
    [
      'minimum without type',
      { minimum: 2 },
      'minimum needs type "number" or "integer" beside it',
    ],
    [
      'properties on an array',
      { type: 'array', items: {}, properties: {} },
      'properties needs type "object" beside it',
    ],
    [
      'items without type',
      { items: { type: 'string' } },
      'items needs type "array" beside it',
    ],
    [
      'minItems without items',
      { type: 'array', minItems: 1 },
      'minItems and maxItems need items beside them',
    ],
    [
      'maxItems without items',
      { type: 'array', maxItems: 1 },
      'minItems and maxItems need items beside them',
    ],
  ])('rejects %s', (_name, schema, message) => {
    const parsed = sliceJsonSchemaSchema.safeParse(schema);
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues.map((i) => i.message)).toContain(message);
  });

  it('applies at any depth', () => {
    expect(
      sliceJsonSchemaSchema.safeParse({
        type: 'object',
        properties: { a: { pattern: '^a$' } },
      }).success,
    ).toBe(false);
  });
});

describe('enum and const stand alone (review 1)', () => {
  it.each([
    [
      'minLength beside enum',
      { type: 'string', enum: ['ab'], minLength: 3 },
      "minLength can't be combined with enum or const",
    ],
    [
      'pattern beside const',
      { type: 'string', const: 'a', pattern: '^b' },
      "pattern can't be combined with enum or const",
    ],
    [
      'maximum beside enum',
      { type: 'number', enum: [1, 9], maximum: 5 },
      "maximum can't be combined with enum or const",
    ],
    [
      'an enum value of another type',
      { type: 'string', enum: ['x', 1] },
      'enum value 1 is not of type "string"',
    ],
    [
      'a const of another type',
      { type: 'integer', const: 1.5 },
      'const value 0 is not of type "integer"',
    ],
    [
      'a primitive enum value under type "array"',
      { type: 'array', items: {}, enum: ['a'] },
      'enum value 0 is not of type "array"',
    ],
    [
      'a null const under type "object"',
      { type: 'object', const: null },
      'const value 0 is not of type "object"',
    ],
    [
      'an array enum value',
      { enum: [[1]] },
      'enum value 0 must be a string, number, boolean or null',
    ],
    [
      'an object const',
      { const: { a: 1 } },
      'const value 0 must be a string, number, boolean or null',
    ],
  ])('rejects %s', (_name, schema, message) => {
    expect(messages(schema)).toContain(message);
  });

  it.each([
    ['typed enum', { type: 'string', enum: ['a', 'b'] }, 'a', 'c'],
    ['untyped enum', { enum: ['a', 1] }, 1, 2],
    ['typed const', { type: 'boolean', const: true }, true, false],
    ['integer enum', { type: 'integer', enum: [1, 2] }, 2, 3],
  ])('accepts and enforces a %s', (_name, schema, valid, invalid) => {
    expect(messages(schema)).toEqual([]);
    const compiled = compileSliceSchema(sliceJsonSchemaSchema.parse(schema));
    expect(compiled.safeParse(valid).success).toBe(true);
    expect(compiled.safeParse(invalid).success).toBe(false);
  });
});

describe('required names declared properties (review 1)', () => {
  it('rejects a required field missing from properties', () => {
    expect(
      messages({ type: 'object', required: ['key'], properties: { a: {} } }),
    ).toContain('required field "key" is not in properties');
    expect(messages({ type: 'object', required: ['key'] })).toContain(
      'required field "key" is not in properties',
    );
  });

  it('accepts and enforces a declared required field', () => {
    const schema = {
      type: 'object',
      required: ['key'],
      properties: { key: { type: 'string' } },
    };
    expect(messages(schema)).toEqual([]);
    const compiled = compileSliceSchema(sliceJsonSchemaSchema.parse(schema));
    expect(compiled.safeParse({ key: 'k' }).success).toBe(true);
    expect(compiled.safeParse({}).success).toBe(false);
  });
});
