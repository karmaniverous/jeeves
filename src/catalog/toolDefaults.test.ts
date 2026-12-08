import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import {
  fillDefaults,
  hasDefault,
  relaxedObjects,
  relaxedRequired,
  stripPaths,
} from './toolDefaults.js';

const point = z.object({ x: z.number(), y: z.number().default(0) });

describe('hasDefault', () => {
  it.each([
    ['a default', z.string().default('a'), true],
    ['a nullable default', z.string().default('a').nullable(), true],
    ['a readonly default', z.string().default('a').readonly(), true],
    ['an optional field', z.string().optional(), false],
    ['a prefault', z.string().prefault('a'), false],
    ['a catch', z.string().catch('a'), false],
    ['a plain field', z.string(), false],
  ])('%s: %s', (_label, schema, expected) => {
    expect(hasDefault(schema)).toBe(expected);
  });
});

describe('relaxedObjects', () => {
  it.each([
    ['a nested object', z.object({ p: point })],
    [
      'an optional nullable object',
      z.object({ p: point.nullable().optional() }),
    ],
    ['array elements', z.object({ p: z.array(point) })],
    ['record values', z.object({ p: z.record(z.string(), point) })],
    [
      'a discriminated-union member',
      z.object({
        p: z.discriminatedUnion('k', [point.extend({ k: z.literal('a') })]),
      }),
    ],
  ])('relaxes %s', (_label, root) => {
    const relaxed = relaxedObjects(root);
    expect(relaxed.has(root)).toBe(true);
    expect(relaxed.size).toBe(2);
  });

  it.each([
    ['a plain union', z.union([point, z.string()])],
    ['an intersection', z.intersection(point, z.object({}))],
    ['a tuple item', z.tuple([point])],
    ['a tuple rest element', z.tuple([z.string()], point)],
    ['a lazy schema', z.lazy(() => point)],
    ['a pipe', point.pipe(z.object({ x: z.number(), y: z.number() }))],
    ['a prefault', point.prefault({ x: 0 })],
    ['a nonoptional', point.optional().nonoptional()],
  ])('does not relax an object also reached through %s', (_label, wrapper) => {
    // `ok` reaches `point` in a relaxed position, so only the walk through
    // the wrapper can mark it unrelaxed.
    const root = z.object({ ok: point, bad: wrapper });
    expect(relaxedObjects(root).has(point)).toBe(false);
    expect(relaxedObjects(root).has(root)).toBe(true);
  });

  it('does not relax an object also reached through a catchall', () => {
    const root = z.object({ ok: point }).catchall(point);
    expect(relaxedObjects(root).has(point)).toBe(false);
  });
});

describe('relaxedRequired', () => {
  it('drops defaulted fields and keeps the rest and the kept names', () => {
    const object = z.object({
      a: z.string(),
      b: z.string().default('b'),
      c: z.string().default('c'),
    });
    expect(relaxedRequired(object, ['a', 'b', 'c'], new Set(['c']))).toEqual([
      'a',
      'c',
    ]);
  });
});

describe('fillDefaults and stripPaths', () => {
  const run = (root: z.ZodObject, value: unknown, skip?: Set<string>) =>
    fillDefaults(root, value, relaxedObjects(root), skip);

  it('fills omitted defaults at every relaxed depth and records each path', () => {
    const root = z.object({
      top: z.boolean().default(true),
      p: point,
      list: z.array(point),
      map: z.record(z.string(), point),
      u: z.discriminatedUnion('k', [
        z.object({ k: z.literal('a'), n: z.number().default(1) }),
        z.object({ k: z.literal('b') }),
      ]),
      nd: z.string().default('n').nullable(),
    });
    const { value, filled } = run(root, {
      p: { x: 1 },
      list: [{ x: 2 }, { x: 3, y: 9 }],
      map: { m: { x: 4 } },
      u: { k: 'a' },
    });
    expect(value).toEqual({
      top: true,
      p: { x: 1, y: 0 },
      list: [
        { x: 2, y: 0 },
        { x: 3, y: 9 },
      ],
      map: { m: { x: 4, y: 0 } },
      u: { k: 'a', n: 1 },
      nd: 'n',
    });
    expect(filled).toEqual([
      ['top'],
      ['p', 'y'],
      ['list', 0, 'y'],
      ['map', 'm', 'y'],
      ['u', 'n'],
      ['nd'],
    ]);
  });

  it('leaves a supplied value alone', () => {
    const root = z.object({ b: z.boolean().default(true) });
    expect(run(root, { b: false })).toEqual({
      value: { b: false },
      filled: [],
    });
  });

  it('does not fill a skipped top-level field or a prefault', () => {
    const root = z.object({
      id: z.string().default('x'),
      p: z.string().prefault('p'),
    });
    expect(run(root, {}, new Set(['id']))).toEqual({ value: {}, filled: [] });
  });

  it('does not fill inside an unrelaxed object or an unmatched union member', () => {
    const root = z.object({
      plain: z.union([point, z.string()]),
      u: z.discriminatedUnion('k', [point.extend({ k: z.literal('a') })]),
    });
    expect(run(root, { plain: { x: 1 }, u: { k: 'z', x: 1 } }).filled).toEqual(
      [],
    );
  });

  it('strips the filled paths after an encode, so the service applies its default', () => {
    const root = z.object({ p: point, list: z.array(point) });
    const { value, filled } = run(root, { p: { x: 1 }, list: [{ x: 2 }] });
    const encoded = stripPaths(z.encode(root, value as never), filled);
    expect(encoded).toEqual({ p: { x: 1 }, list: [{ x: 2 }] });
    expect(root.parse(encoded)).toEqual({
      p: { x: 1, y: 0 },
      list: [{ x: 2, y: 0 }],
    });
  });

  it('ignores a path that no longer exists', () => {
    expect(
      stripPaths({ a: 1 }, [
        ['b', 'c'],
        ['a', 'x'],
      ]),
    ).toEqual({ a: 1 });
  });
});

describe('nested discriminated unions', () => {
  it('fills a defaulted field in a member of a nested discriminated union', () => {
    const inner = z.discriminatedUnion('k', [
      z.object({ k: z.literal('a'), n: z.number().default(1) }),
      z.object({ k: z.literal('b') }),
    ]);
    const root = z.object({
      u: z.discriminatedUnion('k', [inner, z.object({ k: z.literal('c') })]),
    });
    const { value, filled } = fillDefaults(
      root,
      { u: { k: 'a' } },
      relaxedObjects(root),
    );
    expect(value).toEqual({ u: { k: 'a', n: 1 } });
    expect(filled).toEqual([['u', 'n']]);
  });
});

describe('edge positions', () => {
  it('leaves a null nullable object alone', () => {
    const root = z.object({ p: point.nullable() });
    expect(fillDefaults(root, { p: null }, relaxedObjects(root))).toEqual({
      value: { p: null },
      filled: [],
    });
  });

  it('matches an enum discriminator', () => {
    const root = z.object({
      u: z.discriminatedUnion('k', [
        z.object({ k: z.enum(['a', 'b']), n: z.number().default(1) }),
        z.object({ k: z.literal('c') }),
      ]),
    });
    expect(
      fillDefaults(root, { u: { k: 'b' } }, relaxedObjects(root)).value,
    ).toEqual({ u: { k: 'b', n: 1 } });
  });

  it('strips nothing through a value that is not an object', () => {
    expect(stripPaths({ a: 1 }, [['a', 'b', 'c']])).toEqual({ a: 1 });
  });
});
