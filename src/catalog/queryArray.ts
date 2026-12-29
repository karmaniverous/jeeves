/**
 * Query-string array helper (spec 5.2).
 *
 * @module
 */

import { z } from 'zod';

/**
 * Item schemas of the codecs built by {@link queryArray}, so rule 6 can
 * recognise the codecs.
 */
const queryArrayItems = new WeakMap<z.core.$ZodType, z.core.$ZodType>();

/**
 * A query field holding a list. Fastify delivers a repeated key as an array
 * but a single occurrence as a plain value; this accepts either and always
 * yields an array.
 *
 * @remarks
 * A codec, so both sides convert to JSON Schema (spec 5.2 rule 7): the input
 * side is "an array or one value" (the wire shape), the output side "an
 * array" (what handlers and tools see). The array branch is tried first, so
 * a coercing `item` never swallows a whole array (`String(['a', 'b'])`).
 *
 * @param item - Schema for one value; must itself accept string input.
 * @returns The codec.
 */
export function queryArray<T extends z.ZodType>(item: T) {
  const list = z.array(item);
  const schema = z.codec(z.union([list, item]), list, {
    decode: (value) =>
      (Array.isArray(value) ? value : [value]) as z.input<typeof list>,
    encode: (value: unknown) => value as z.output<typeof list>,
  });
  queryArrayItems.set(schema, item);
  return schema;
}

/**
 * The item schema of a {@link queryArray} codec.
 *
 * @param schema - Schema to test.
 * @returns Its item schema, or undefined for any other schema.
 */
export function queryArrayItem(
  schema: z.core.$ZodType,
): z.core.$ZodType | undefined {
  return queryArrayItems.get(schema);
}
