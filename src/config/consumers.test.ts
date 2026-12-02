import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type ConsumerConfigs, consumersSchema } from './consumers.js';

describe('consumersSchema', () => {
  it('keeps $secrets and every other slice field', () => {
    const value: ConsumerConfigs = {
      'jeeves-server-openclaw': { $secrets: ['key'], key: 's', n: 1 },
      other: {},
    };
    expect(consumersSchema.parse(value)).toEqual(value);
  });

  it('works as an optional key of a parent schema', () => {
    const parent = z.object({
      port: z.number(),
      consumers: consumersSchema.optional(),
    });
    expect(parent.parse({ port: 1 })).toEqual({ port: 1 });
    expect(
      parent.parse({ port: 1, consumers: { c: { $secrets: ['k'], k: 'v' } } }),
    ).toEqual({ port: 1, consumers: { c: { $secrets: ['k'], k: 'v' } } });
  });

  it.each([
    ['a non-object slice', { c: 'x' }],
    ['a non-array $secrets', { c: { $secrets: 'k' } }],
    ['a non-string $secrets entry', { c: { $secrets: [1] } }],
    ['an empty consumerId', { '': {} }],
  ])('rejects %s', (_label, value) => {
    expect(consumersSchema.safeParse(value).success).toBe(false);
  });
});
