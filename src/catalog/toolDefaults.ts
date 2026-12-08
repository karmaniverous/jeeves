/**
 * Defaulted tool parameters at every depth (Decisions 124, 129): which object
 * schemas are relaxed, the `required` they publish, and the fill and strip
 * that leave omitted defaults off a request. Pure; reads schemas through
 * `_zod.def`.
 *
 * @module
 */

import type { z } from 'zod';

import { defOf } from './schemaHelpers.js';

/** A Zod schema, as `/catalog` reads it. */
type Schema = z.core.$ZodType;

/** A path into a value: object keys and array indices. */
export type ValuePath = readonly (string | number)[];

/**
 * Wrappers a relaxed object may sit under (Decision 129): they keep the
 * value's shape. Any other wrapper (`.prefault()`, `.nonoptional()`,
 * `.catch()`) ends relaxation, as the spec's boundary states.
 */
const KEEPS_SHAPE = new Set(['optional', 'nullable', 'readonly', 'default']);

/** A child schema and whether its position keeps a relaxed object relaxed. */
type Child = [Schema, boolean];

/** An object schema's definition. */
interface ObjectDef {
  shape: Record<string, Schema>;
  catchall?: Schema;
}

/** A union's definition; `discriminator` is set on discriminated unions. */
interface UnionDef {
  options: Schema[];
  discriminator?: string;
}

/** The child slots of the remaining schema types the walk descends into. */
interface OtherDef {
  type: string;
  innerType?: Schema;
  left?: Schema;
  right?: Schema;
  in?: Schema;
  out?: Schema;
  items?: Schema[];
  rest?: Schema | null;
  getter?: () => Schema;
}

/** A schema definition, typed only as far as the walk reads it. */
type AnyDef = { type: string } & Partial<
  ObjectDef & UnionDef & Omit<OtherDef, 'type'>
> & {
    element?: Schema;
    keyType?: Schema;
    valueType?: Schema;
    defaultValue?: unknown;
  };

const walkDef = (schema: Schema): AnyDef => defOf(schema);
const objectDef = (schema: Schema): ObjectDef =>
  defOf(schema) as unknown as ObjectDef;
const unionDef = (schema: Schema): UnionDef =>
  defOf(schema) as unknown as UnionDef;
const innerOf = (schema: Schema): Schema =>
  (defOf(schema) as { innerType: Schema }).innerType;

/**
 * The `.default()` under a field's `.nullable()` and `.readonly()`
 * wrappers, if any.
 *
 * @param field - Field schema.
 * @returns The default's definition, or undefined.
 */
function defaultOf(field: Schema): AnyDef | undefined {
  const def = walkDef(field);
  if (def.type === 'default') return def;
  if (def.type === 'nullable' || def.type === 'readonly')
    return defaultOf(innerOf(field));
  return undefined;
}

/**
 * Whether a field has a `.default()`, directly or under `.nullable()` or
 * `.readonly()`, so a caller may omit it.
 *
 * @param field - Field schema.
 * @returns True for a defaulted field.
 */
export const hasDefault = (field: Schema): boolean =>
  defaultOf(field) !== undefined;

/**
 * Children of a schema the walk descends into, each with whether that
 * position keeps a relaxed object relaxed.
 *
 * @param schema - The schema.
 * @returns Its children.
 */
function childrenOf(schema: Schema): Child[] {
  const def = walkDef(schema);
  switch (def.type) {
    case 'object': {
      const { shape, catchall } = objectDef(schema);
      return [
        ...Object.values(shape).map((s): Child => [s, true]),
        ...(catchall ? [[catchall, false] as Child] : []),
      ];
    }
    case 'array':
      return [[def.element as Schema, true]];
    case 'record':
      return [
        [def.keyType as Schema, false],
        [def.valueType as Schema, true],
      ];
    case 'union': {
      const { options, discriminator } = unionDef(schema);
      return options.map((o): Child => [o, discriminator !== undefined]);
    }
    default:
      if (KEEPS_SHAPE.has(def.type)) return [[innerOf(schema), true]];
      return [
        def.innerType,
        def.left,
        def.right,
        def.in,
        def.out,
        ...(def.items ?? []),
        def.rest ?? undefined,
        def.type === 'lazy' ? def.getter?.() : undefined,
      ]
        .filter((s): s is Schema => s !== undefined)
        .map((s): Child => [s, false]);
  }
}

/**
 * The object schemas whose defaulted fields may be omitted: those reached
 * only through object fields, array elements, record values,
 * discriminated-union members and shape-keeping wrappers. Decided per
 * schema, since `z.toJSONSchema` converts a reused schema once.
 *
 * @param root - The merged input schema.
 * @returns The relaxed object schemas.
 */
export function relaxedObjects(root: Schema): ReadonlySet<Schema> {
  const reached = new Map<Schema, Set<boolean>>();
  const walk = (schema: Schema, relaxed: boolean): void => {
    const seen = reached.get(schema) ?? new Set<boolean>();
    if (seen.has(relaxed)) return;
    seen.add(relaxed);
    reached.set(schema, seen);
    for (const [child, keeps] of childrenOf(schema))
      walk(child, relaxed && keeps);
  };
  walk(root, true);
  return new Set(
    [...reached]
      .filter(([s, seen]) => walkDef(s).type === 'object' && !seen.has(false))
      .map(([s]) => s),
  );
}

/**
 * The `required` a relaxed object publishes: output mode's, less its
 * defaulted fields and plus `keep` (path parameters).
 *
 * @param object - The object schema.
 * @param outputRequired - Output mode's `required`.
 * @param keep - Fields that stay required regardless.
 * @returns The `required` list.
 */
export function relaxedRequired(
  object: Schema,
  outputRequired: readonly string[],
  keep: ReadonlySet<string> = new Set(),
): string[] {
  const { shape } = objectDef(object);
  return outputRequired.filter(
    (name) => keep.has(name) || !(name in shape && hasDefault(shape[name])),
  );
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The option of a discriminated union a value belongs to, by Zod's own
 * table of each option's discriminator values (`_zod.propValues`, which a
 * nested discriminated union has too).
 *
 * @param union - The union schema.
 * @param value - The value.
 * @returns The option, or undefined for a plain union or no match.
 */
function optionOf(union: Schema, value: unknown): Schema | undefined {
  const { options, discriminator } = unionDef(union);
  if (discriminator === undefined || !isRecord(value)) return undefined;
  const tag = value[discriminator];
  return options.find((option) =>
    (option._zod as { propValues?: Record<string, Set<unknown>> }).propValues?.[
      discriminator
    ]?.has(tag),
  );
}

/**
 * Fill every omitted defaulted field of the relaxed objects in a value with
 * its default (output form), recording each filled path.
 *
 * @param schema - The value's schema.
 * @param value - The value (the parsed shape tools take).
 * @param relaxed - From {@link relaxedObjects}.
 * @param skip - Top-level fields never filled (path parameters).
 * @returns The filled value and the filled paths.
 */
export function fillDefaults(
  schema: Schema,
  value: unknown,
  relaxed: ReadonlySet<Schema>,
  skip: ReadonlySet<string> = new Set(),
): { value: unknown; filled: ValuePath[] } {
  const filled: ValuePath[] = [];
  const fill = (
    s: Schema,
    v: unknown,
    path: ValuePath,
    top: boolean,
  ): unknown => {
    const def = walkDef(s);
    if (KEEPS_SHAPE.has(def.type)) return fill(innerOf(s), v, path, top);
    if (def.type === 'array' && Array.isArray(v)) {
      const element = def.element as Schema;
      return v.map((item, i) => fill(element, item, [...path, i], false));
    }
    if (def.type === 'record' && isRecord(v)) {
      const valueType = def.valueType as Schema;
      return Object.fromEntries(
        Object.entries(v).map(([k, item]) => [
          k,
          fill(valueType, item, [...path, k], false),
        ]),
      );
    }
    if (def.type === 'union') {
      const option = optionOf(s, v);
      return option ? fill(option, v, path, false) : v;
    }
    if (def.type !== 'object' || !relaxed.has(s) || !isRecord(v)) return v;
    const out: Record<string, unknown> = { ...v };
    for (const [key, field] of Object.entries(objectDef(s).shape)) {
      if (out[key] !== undefined) {
        out[key] = fill(field, out[key], [...path, key], false);
      } else if (!(top && skip.has(key))) {
        const fieldDefault = defaultOf(field);
        if (fieldDefault) {
          out[key] = fieldDefault.defaultValue;
          filled.push([...path, key]);
        }
      }
    }
    return out;
  };
  return { value: fill(schema, value, [], true), filled };
}

/**
 * Remove the given paths from a value, in place.
 *
 * @param value - An encoded value with the same structure as the filled one.
 * @param paths - Paths from {@link fillDefaults}.
 * @returns The value.
 */
export function stripPaths<T>(value: T, paths: readonly ValuePath[]): T {
  for (const path of paths) {
    let node: unknown = value;
    for (const key of path.slice(0, -1))
      node =
        isRecord(node) || Array.isArray(node)
          ? (node as Record<string | number, unknown>)[key]
          : undefined;
    const last = path[path.length - 1];
    if (isRecord(node)) Reflect.deleteProperty(node, String(last));
  }
  return value;
}
