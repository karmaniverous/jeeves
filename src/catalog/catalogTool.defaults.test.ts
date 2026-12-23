/**
 * Defaulted fields and presets in the shared tool definition and request
 * (Decisions 124, 127, 129).
 */
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { catalogToolDefinition, toolInputToRequest } from './catalogTool.js';
import type { CatalogEntry } from './types.js';

const point = z.object({ x: z.number(), y: z.number().default(0) });
/** A separate object for the plain union, so `point` stays relaxed. */
const unionPoint = z.object({ x: z.number(), y: z.number().default(0) });

const entry: CatalogEntry = {
  name: 'createJob',
  method: 'POST',
  path: '/jobs/:id',
  description: 'Create a job.',
  params: z.object({ id: z.string().default('ignored') }),
  query: z.object({
    dryRun: z.stringbool().default(false),
    tag: z.string(),
  }),
  body: z.object({
    name: z.string(),
    enabled: z.boolean().default(true),
    type: z.enum(['script', 'session']).default('script'),
    near: point,
    path: z.array(point).optional(),
    weights: z.record(z.string(), point).optional(),
    filter: z
      .discriminatedUnion('kind', [
        z.object({ kind: z.literal('tag'), limit: z.number().default(5) }),
        z.object({ kind: z.literal('all') }),
      ])
      .optional(),
    shape: z.union([unionPoint, z.string()]).optional(),
    note: z.string().prefault('none'),
  }),
  response: z.object({}),
  auth: 'none',
  kind: 'write',
};

interface Schema {
  properties: Record<string, Schema & { default?: unknown }>;
  required?: string[];
  items?: Schema;
  additionalProperties?: Schema;
  oneOf?: Schema[];
  anyOf?: Schema[];
}

const definition = (options: Parameters<typeof catalogToolDefinition>[1]) =>
  catalogToolDefinition(entry, options).inputSchema as unknown as Schema;

describe('catalogToolDefinition: defaulted fields', () => {
  const schema = definition({ prefix: 'runner' });

  it('does not require a top-level defaulted field, and keeps its default', () => {
    expect(schema.required).toEqual(['id', 'tag', 'name', 'near', 'note']);
    expect(schema.properties.enabled.default).toBe(true);
    expect(schema.properties.dryRun.default).toBe(false);
  });

  it('keeps a defaulted path parameter required', () => {
    expect(schema.required).toContain('id');
  });

  it('does not require a defaulted field in a nested object, array element, record value or union member', () => {
    expect(schema.properties.near.required).toEqual(['x']);
    expect(schema.properties.path.items?.required).toEqual(['x']);
    expect(schema.properties.weights.additionalProperties?.required).toEqual([
      'x',
    ]);
    expect(schema.properties.filter.oneOf?.[0].required).toEqual(['kind']);
  });

  it('keeps required inside a plain union and for a prefault', () => {
    expect(schema.properties.shape.anyOf?.[0].required).toEqual(['x', 'y']);
    expect(schema.required).toContain('note');
  });

  it('keeps an object reused in a plain union required everywhere', () => {
    const reused: CatalogEntry = {
      ...entry,
      params: undefined,
      path: '/p',
      query: undefined,
      body: z.object({ a: point, b: z.union([point, z.string()]) }),
    };
    const s = catalogToolDefinition(reused, { prefix: 'r' })
      .inputSchema as unknown as Schema;
    expect(s.properties.a.required).toEqual(['x', 'y']);
  });

  it('applies presets: fixed removed, defaults not required, aliases renamed', () => {
    const s = definition({
      prefix: 'runner',
      inputAliases: { id: 'jobId' },
      defaults: { tag: 't' },
      fixed: { note: 'n' },
    });
    expect(s.properties).not.toHaveProperty('note');
    expect(s.properties).toHaveProperty('jobId');
    expect(s.required).toEqual(['jobId', 'name', 'near']);
  });

  it.each([
    [{ defaults: { nope: 1 } }, 'defaults parameter "nope" is not a parameter'],
    [{ fixed: { id: 'x' } }, 'fixed parameter "id" is not a parameter'],
    [
      { defaults: { tag: 'a' }, fixed: { tag: 'b' } },
      '"tag" is in both defaults and fixed',
    ],
  ])('throws for presets %j', (presets, message) => {
    expect(() =>
      catalogToolDefinition(entry, {
        prefix: 'runner',
        inputAliases: { id: 'jobId' },
        ...presets,
      }),
    ).toThrow(message);
  });

  it('drops required when nothing is left', () => {
    const optionalOnly: CatalogEntry = {
      ...entry,
      params: undefined,
      path: '/p',
      query: undefined,
      body: z.object({ on: z.boolean().default(true) }),
    };
    expect(
      catalogToolDefinition(optionalOnly, { prefix: 'r' }).inputSchema,
    ).not.toHaveProperty('required');
  });
});

describe('toolInputToRequest: defaulted fields', () => {
  const minimal = {
    id: 'j1',
    tag: 't',
    name: 'n',
    near: { x: 1 },
    note: 'x',
  };

  it('leaves omitted defaulted fields off the request at every relaxed depth', () => {
    const request = toolInputToRequest(entry, {
      ...minimal,
      path: [{ x: 2 }],
      weights: { w: { x: 3 } },
      filter: { kind: 'tag' },
    });
    expect(request.path).toBe('/jobs/j1');
    expect(request.query).toEqual([['tag', 't']]);
    expect(request.body).toEqual({
      name: 'n',
      near: { x: 1 },
      path: [{ x: 2 }],
      weights: { w: { x: 3 } },
      filter: { kind: 'tag' },
      note: 'x',
    });
  });

  it('encodes supplied defaulted fields as today', () => {
    const request = toolInputToRequest(entry, {
      ...minimal,
      dryRun: true,
      enabled: false,
      near: { x: 1, y: 2 },
    });
    expect(request.query).toEqual([
      ['dryRun', 'true'],
      ['tag', 't'],
    ]);
    expect(request.body).toMatchObject({
      enabled: false,
      near: { x: 1, y: 2 },
    });
  });

  it('lets the service parse restore every default', () => {
    const request = toolInputToRequest(entry, minimal);
    expect(z.object(entry.body?.shape ?? {}).parse(request.body)).toMatchObject(
      { enabled: true, type: 'script', near: { x: 1, y: 0 } },
    );
  });

  it('still refuses an omitted path parameter, even with a default', () => {
    expect(() =>
      toolInputToRequest(entry, { ...minimal, id: undefined }),
    ).toThrow();
  });

  it('still refuses an omitted field inside a plain union', () => {
    expect(() =>
      toolInputToRequest(entry, { ...minimal, shape: { x: 1 } }),
    ).toThrow();
  });
});
