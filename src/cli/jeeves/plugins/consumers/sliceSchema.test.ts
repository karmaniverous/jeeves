/**
 * Tests for the consumer slice schema subset: one row per supported keyword
 * (accepted by the subset schema and enforced once compiled with
 * `z.fromJSONSchema`), unsupported keywords rejected at any depth, the
 * object root rule, and a schema Zod itself can't compile.
 */

import { describe, expect, it } from 'vitest';

import {
  compileSliceSchema,
  type SliceJsonSchema,
  sliceJsonSchemaSchema,
  sliceRootSchema,
} from './sliceSchema.js';

interface KeywordRow {
  keyword: string;
  schema: SliceJsonSchema;
  valid: unknown;
  invalid: unknown;
}

const keywordRows: KeywordRow[] = [
  {
    keyword: 'type: object',
    schema: { type: 'object' },
    valid: {},
    invalid: 'x',
  },
  {
    keyword: 'type: string',
    schema: { type: 'string' },
    valid: 'x',
    invalid: 1,
  },
  {
    keyword: 'type: number',
    schema: { type: 'number' },
    valid: 1.5,
    invalid: 'x',
  },
  {
    keyword: 'type: integer',
    schema: { type: 'integer' },
    valid: 2,
    invalid: 1.5,
  },
  {
    keyword: 'type: boolean',
    schema: { type: 'boolean' },
    valid: true,
    invalid: 'true',
  },
  {
    keyword: 'type: array',
    schema: { type: 'array' },
    valid: [1],
    invalid: {},
  },
  {
    keyword: 'properties',
    schema: { type: 'object', properties: { a: { type: 'string' } } },
    valid: { a: 'x' },
    invalid: { a: 1 },
  },
  {
    keyword: 'required',
    schema: {
      type: 'object',
      properties: { a: { type: 'string' } },
      required: ['a'],
    },
    valid: { a: 'x' },
    invalid: {},
  },
  {
    keyword: 'additionalProperties',
    schema: {
      type: 'object',
      properties: { a: { type: 'string' } },
      additionalProperties: false,
    },
    valid: { a: 'x' },
    invalid: { a: 'x', b: 1 },
  },
  {
    keyword: 'items',
    schema: { type: 'array', items: { type: 'string' } },
    valid: ['x'],
    invalid: [1],
  },
  { keyword: 'enum', schema: { enum: ['a', 'b'] }, valid: 'b', invalid: 'c' },
  { keyword: 'const', schema: { const: 'a' }, valid: 'a', invalid: 'b' },
  {
    keyword: 'minLength',
    schema: { type: 'string', minLength: 2 },
    valid: 'ab',
    invalid: 'a',
  },
  {
    keyword: 'maxLength',
    schema: { type: 'string', maxLength: 2 },
    valid: 'ab',
    invalid: 'abc',
  },
  {
    keyword: 'pattern',
    schema: { type: 'string', pattern: '^k-[0-9]+$' },
    valid: 'k-12',
    invalid: 'k-x',
  },
  {
    keyword: 'minimum',
    schema: { type: 'number', minimum: 1 },
    valid: 1,
    invalid: 0,
  },
  {
    keyword: 'maximum',
    schema: { type: 'number', maximum: 1 },
    valid: 1,
    invalid: 2,
  },
  {
    keyword: 'minItems',
    schema: { type: 'array', items: { type: 'number' }, minItems: 1 },
    valid: [1],
    invalid: [],
  },
  {
    keyword: 'maxItems',
    schema: { type: 'array', items: { type: 'number' }, maxItems: 1 },
    valid: [1],
    invalid: [1, 2],
  },
  // Annotations: accepted and compiled, the type still enforced.
  {
    keyword: 'default',
    schema: { type: 'string', default: 'd' },
    valid: 'x',
    invalid: 1,
  },
  {
    keyword: 'description',
    schema: { type: 'string', description: 'A key.' },
    valid: 'x',
    invalid: 1,
  },
];

describe('sliceJsonSchemaSchema and compileSliceSchema', () => {
  it.each(keywordRows)(
    'accepts and enforces $keyword',
    ({ schema, valid, invalid }) => {
      expect(sliceJsonSchemaSchema.safeParse(schema).success).toBe(true);
      const compiled = compileSliceSchema(schema);
      expect(compiled.safeParse(valid).success).toBe(true);
      expect(compiled.safeParse(invalid).success).toBe(false);
    },
  );

  const unsupported: [string, Record<string, unknown>][] = [
    ['format', { type: 'string', format: 'uri' }],
    ['$ref', { $ref: '#/definitions/x' }],
    ['oneOf', { oneOf: [{ type: 'string' }] }],
    ['additionalProperties as an object', { additionalProperties: {} }],
    ['type as an array', { type: ['string', 'null'] }],
    ['an unknown type', { type: 'null' }],
    ['a negative minLength', { type: 'string', minLength: -1 }],
    ['an empty enum', { enum: [] }],
  ];

  describe.each([
    ['at the root', (s: Record<string, unknown>) => s],
    [
      'nested in properties',
      (s: Record<string, unknown>) => ({
        type: 'object',
        properties: { a: s },
      }),
    ],
    [
      'nested in items',
      (s: Record<string, unknown>) => ({ type: 'array', items: s }),
    ],
  ])('%s', (_where, wrap) => {
    it.each(unsupported)('rejects %s', (_name, schema) => {
      expect(sliceJsonSchemaSchema.safeParse(wrap(schema)).success).toBe(false);
    });
  });
});

describe('sliceRootSchema', () => {
  it.each([
    ['type "string"', { type: 'string' }],
    ['no type', { description: 'x' }],
  ])('rejects a root with %s', (_name, schema) => {
    const parsed = sliceRootSchema.safeParse(schema);
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toBe(
      'The slice schema must have type "object"',
    );
  });

  it('accepts an object root', () => {
    expect(sliceRootSchema.safeParse({ type: 'object' }).success).toBe(true);
  });
});

describe('compileSliceSchema', () => {
  it('throws when z.fromJSONSchema rejects the schema (bad pattern)', () => {
    expect(() =>
      compileSliceSchema({ type: 'string', pattern: '(' }),
    ).toThrow();
  });
});
