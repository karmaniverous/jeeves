/**
 * The JSON Schema keyword subset a consumer may use for its config slice,
 * and its compilation to Zod with `z.fromJSONSchema`. Pure.
 *
 * @remarks
 * Zod marks `z.fromJSONSchema` semi-experimental, so only a documented subset
 * is accepted (spec 5.8): `type` (`object`, `string`, `number`, `integer`,
 * `boolean`, `array`), `properties`, `required`, `additionalProperties`
 * (boolean), `items`, `enum`, `const`, `minLength`, `maxLength`, `pattern`,
 * `minimum`, `maximum`, `minItems`, `maxItems`, `default`, `description`.
 * Any other keyword fails, at any depth. The root must be `type: "object"`
 * (a slice is an object). A type-specific keyword needs the matching `type`
 * beside it (`minLength`, `maxLength`, `pattern`: `string`; `minimum`,
 * `maximum`: `number` or `integer`; `items`, `minItems`, `maxItems`:
 * `array`; `properties`, `required`, `additionalProperties`: `object`), and
 * `minItems`/`maxItems` need `items`: Zod 4.6.7 silently drops those
 * constraints otherwise, so they are refused rather than lost. Each keyword
 * has a test, so a Zod change fails jeeves' CI instead of reaching a user.
 *
 * @module
 */

import { z } from 'zod';

const count = z.int().nonnegative().optional();

/** Type-specific keywords and the `type` values they need. */
const KEYWORD_TYPES: Readonly<Record<string, readonly string[]>> = {
  minLength: ['string'],
  maxLength: ['string'],
  pattern: ['string'],
  minimum: ['number', 'integer'],
  maximum: ['number', 'integer'],
  items: ['array'],
  minItems: ['array'],
  maxItems: ['array'],
  properties: ['object'],
  required: ['object'],
  additionalProperties: ['object'],
};

/**
 * Whether an `enum`/`const` value, already known to be a primitive, is of a
 * JSON Schema `type` (so no primitive is an array or an object).
 */
const TYPE_CHECKS: Readonly<Record<string, (value: unknown) => boolean>> = {
  string: (v) => typeof v === 'string',
  number: (v) => typeof v === 'number',
  integer: (v) => Number.isInteger(v),
  boolean: (v) => typeof v === 'boolean',
  array: () => false,
  object: () => false,
};

/** Values Zod's `enum`/`const` compare correctly (by identity). */
const isPrimitive = (v: unknown): boolean =>
  v === null || ['string', 'number', 'boolean'].includes(typeof v);

/** The keyword fields of a schema that `checkValues` reads. */
interface ValueKeywords {
  type?: string;
  enum?: unknown[];
  const?: unknown;
}

/**
 * Refuse what Zod 4.6.7 drops beside `enum`/`const`: other constraints,
 * values of another `type` (Zod ignores `type` there) and non-primitive
 * values (never equal under Zod's comparison).
 */
function checkValues(
  schema: ValueKeywords & Record<string, unknown>,
  ctx: z.core.$RefinementCtx,
): void {
  const keyword =
    'enum' in schema ? 'enum' : 'const' in schema ? 'const' : undefined;
  if (keyword === undefined) return;
  if ('enum' in schema && 'const' in schema) {
    ctx.addIssue({
      code: 'custom',
      path: ['const'],
      message: "enum and const can't be combined",
    });
  }
  for (const other of Object.keys(KEYWORD_TYPES)) {
    if (other in schema) {
      ctx.addIssue({
        code: 'custom',
        path: [other],
        message: `${other} can't be combined with enum or const`,
      });
    }
  }
  const values = schema.enum ?? [schema.const];
  const typeCheck =
    schema.type === undefined ? undefined : TYPE_CHECKS[schema.type];
  values.forEach((value, index) => {
    const problem = !isPrimitive(value)
      ? 'must be a string, number, boolean or null'
      : typeCheck && !typeCheck(value)
        ? `is not of type "${String(schema.type)}"`
        : undefined;
    if (problem) {
      ctx.addIssue({
        code: 'custom',
        path: [keyword],
        message: `${keyword} value ${String(index)} ${problem}`,
      });
    }
  });
}

/**
 * Strict schema of the supported subset (recursive through `properties` and
 * `items`): any other keyword is an error.
 */
export const sliceJsonSchemaSchema = z
  .strictObject({
    /** One of the supported JSON types. */
    type: z
      .enum(['object', 'string', 'number', 'integer', 'boolean', 'array'])
      .optional(),
    /** Object properties. */
    get properties() {
      return z.record(z.string(), sliceJsonSchemaSchema).optional();
    },
    /** Required property names. */
    required: z.array(z.string()).optional(),
    /** Whether properties not listed are allowed. */
    additionalProperties: z.boolean().optional(),
    /** Array item schema. */
    get items() {
      return sliceJsonSchemaSchema.optional();
    },
    /** Allowed values. */
    enum: z.array(z.unknown()).min(1).optional(),
    /** The only allowed value. */
    const: z.unknown().optional(),
    /** Minimum string length. */
    minLength: count,
    /** Maximum string length. */
    maxLength: count,
    /** String pattern (a JavaScript regular expression source). */
    pattern: z.string().optional(),
    /** Inclusive lower bound. */
    minimum: z.number().optional(),
    /** Inclusive upper bound. */
    maximum: z.number().optional(),
    /** Minimum array length. */
    minItems: count,
    /** Maximum array length. */
    maxItems: count,
    /** Default value (documentation; the declaration's `defaults` are written). */
    default: z.unknown().optional(),
    /** Description. */
    description: z.string().optional(),
  })
  .superRefine((schema, ctx) => {
    for (const [keyword, types] of Object.entries(KEYWORD_TYPES)) {
      if (!(keyword in schema)) continue;
      if (schema.type === undefined || !types.includes(schema.type)) {
        ctx.addIssue({
          code: 'custom',
          path: [keyword],
          message: `${keyword} needs type ${types.map((t) => `"${t}"`).join(' or ')} beside it`,
        });
      }
    }
    checkValues(schema, ctx);
    for (const field of schema.required ?? []) {
      if (!Object.hasOwn(schema.properties ?? {}, field)) {
        ctx.addIssue({
          code: 'custom',
          path: ['required'],
          message: `required field "${field}" is not in properties`,
        });
      }
    }
    if (
      (schema.minItems !== undefined || schema.maxItems !== undefined) &&
      schema.items === undefined
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['items'],
        message: 'minItems and maxItems need items beside them',
      });
    }
  });

/** A schema in the supported subset. */
export type SliceJsonSchema = z.infer<typeof sliceJsonSchemaSchema>;

/** The root slice schema: the subset, with `type: "object"`. */
export const sliceRootSchema = sliceJsonSchemaSchema.refine(
  (schema) => schema.type === 'object',
  { error: 'The slice schema must have type "object"', path: ['type'] },
);

/**
 * The properties a schema lists: its `properties`; `{}` for a closed schema
 * (`additionalProperties: false`) without them; undefined for an open one.
 *
 * @param schema - Slice schema.
 * @returns The listed properties, or undefined when any field is allowed.
 */
export const listedProperties = (
  schema: SliceJsonSchema,
): Record<string, SliceJsonSchema> | undefined =>
  schema.properties ?? (schema.additionalProperties === false ? {} : undefined);

/** A copy of a schema without its `default` keywords (at any depth). */
function withoutDefaults(schema: SliceJsonSchema): SliceJsonSchema {
  const copy: SliceJsonSchema = { ...schema };
  delete copy.default;
  if (copy.properties) {
    copy.properties = Object.fromEntries(
      Object.entries(copy.properties).map(([k, v]) => [k, withoutDefaults(v)]),
    );
  }
  if (copy.items) copy.items = withoutDefaults(copy.items);
  return copy;
}

/**
 * Compile a slice schema (already checked against the subset) to Zod.
 * `default` keywords are documentation only (the declaration's `defaults`
 * are what is written), so they are left out: Zod would otherwise fill them
 * in while validating and a `required` field would never be missing.
 *
 * @param schema - Slice schema.
 * @returns The Zod schema.
 * @throws Error with Zod's message when `z.fromJSONSchema` rejects it (e.g.
 *   an invalid `pattern`).
 */
export function compileSliceSchema(schema: SliceJsonSchema): z.ZodType {
  return z.fromJSONSchema(
    withoutDefaults(schema) as Parameters<typeof z.fromJSONSchema>[0],
  );
}
