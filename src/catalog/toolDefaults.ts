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

/** Wrappers a relaxed object may sit under: they keep the value's shape. */
const KEEPS_SHAPE = new Set([
  'optional',
  'nullable',
  'readonly',
  'default',
  'prefault',
  'nonoptional',
]);

/** Wrappers whose inner value is the field's value when one is given. */
const UNWRAP = KEEPS_SHAPE;

/** A schema definition with the child slots the walk reads. */
interface WalkDef {
  type: string;
  innerType?: Schema;
  shape?: Record<string, Schema>;
  catchall?: Schema;
  element?: Schema;
  valueType?: Schema;
  keyType?: Schema;
  options?: Schema[];
  discriminator?: string;
  left?: Schema;
  right?: Schema;
  items?: Schema[];
  rest?: Schema | null;
  in?: Schema;
  out?: Schema;
  getter?: () => Schema;
  defaultValue?: unknown;
  values?: readonly unknown[];
  entries?: Record<string, unknown>;
}

const walkDef = (schema: Schema): WalkDef => defOf(schema);

/**
 * The `.default()` under a field's `.nullable()` and `.readonly()`
 * wrappers, if any.
 *
 * @param field - Field schema.
 * @returns The default's definition, or undefined.
 */
function defaultOf(field: Schema): WalkDef | undefined {
  const def = walkDef(field);
  if (def.type === 'default') return def;
  if ((def.type === 'nullable' || def.type === 'readonly') && def.innerType)
    return defaultOf(def.innerType);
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
 * @param def - Schema definition.
 * @returns `[child, keepsRelaxed]` pairs.
 */
function childrenOf(def: WalkDef): [Schema, boolean][] {
  switch (def.type) {
    case 'object':
      return [
        ...Object.values(def.shape ?? {}).map((s): [Schema, boolean] => [
          s,
          true,
        ]),
        ...(def.catchall ? [[def.catchall, false] as [Schema, boolean]] : []),
      ];
    case 'array':
      return def.element ? [[def.element, true]] : [];
    case 'record':
      return [
        ...(def.keyType ? [[def.keyType, false] as [Schema, boolean]] : []),
        ...(def.valueType ? [[def.valueType, true] as [Schema, boolean]] : []),
      ];
    case 'union':
      return (def.options ?? []).map((o) => [
        o,
        def.discriminator !== undefined,
      ]);
    default:
      if (KEEPS_SHAPE.has(def.type) && def.innerType)
        return [[def.innerType, true]];
      return [
        def.innerType,
        def.left,
        def.right,
        def.in,
        def.out,
        def.element,
        def.valueType,
        ...(def.items ?? []),
        ...(def.rest ? [def.rest] : []),
        ...(def.options ?? []),
        ...(def.type === 'lazy' && def.getter ? [def.getter()] : []),
      ]
        .filter((s): s is Schema => s !== undefined)
        .map((s) => [s, false]);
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
    const def = walkDef(schema);
    for (const [child, keeps] of childrenOf(def)) walk(child, relaxed && keeps);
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
  const shape = walkDef(object).shape ?? {};
  return outputRequired.filter(
    (name) => keep.has(name) || !(name in shape && hasDefault(shape[name])),
  );
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The member of a discriminated union a value belongs to.
 *
 * @param def - The union's definition.
 * @param value - The value.
 * @returns The member, or undefined when its discriminator matches none.
 */
function memberOf(def: WalkDef, value: unknown): Schema | undefined {
  if (!def.discriminator || !isRecord(value)) return undefined;
  const tag = value[def.discriminator];
  return (def.options ?? []).find((option) => {
    const field = walkDef(option).shape?.[def.discriminator as string];
    if (!field) return false;
    const fd = walkDef(field);
    return (
      (fd.values ?? []).includes(tag) ||
      Object.values(fd.entries ?? {}).includes(tag)
    );
  });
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
    if (UNWRAP.has(def.type) && def.innerType)
      return v === undefined || v === null
        ? v
        : fill(def.innerType, v, path, top);
    if (def.type === 'array' && def.element && Array.isArray(v)) {
      const element = def.element;
      return v.map((item, i) => fill(element, item, [...path, i], false));
    }
    if (def.type === 'record' && def.valueType && isRecord(v)) {
      const valueType = def.valueType;
      return Object.fromEntries(
        Object.entries(v).map(([k, item]) => [
          k,
          fill(valueType, item, [...path, k], false),
        ]),
      );
    }
    if (def.type === 'union') {
      const member = memberOf(def, v);
      return member ? fill(member, v, path, false) : v;
    }
    if (def.type !== 'object' || !relaxed.has(s) || !isRecord(v)) return v;
    const out: Record<string, unknown> = { ...v };
    for (const [key, field] of Object.entries(def.shape ?? {})) {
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
