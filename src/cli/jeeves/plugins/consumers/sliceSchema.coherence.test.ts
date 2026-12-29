/**
 * Tests for the slice schema subset's coherence rules: a constraint Zod
 * 4.6.7's `z.fromJSONSchema` would silently drop is refused instead.
 */

import { describe, expect, it } from 'vitest';

import { sliceJsonSchemaSchema } from './sliceSchema.js';

describe('keywords need the matching type (Zod drops them otherwise)', () => {
  it.each([
    [
      'minLength on a number',
      { type: 'number', minLength: 2 },
      'minLength needs type "string" beside it',
    ],
    [
      'minItems without items',
      { type: 'array', minItems: 1 },
      'minItems and maxItems need items beside them',
    ],
  ])(
    'rejects %s',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'A rule that is never applied is accepted in a declaration, so a wrong setting passes unnoticed.',
      },
    },
    (_name, schema, message) => {
      const parsed = sliceJsonSchemaSchema.safeParse(schema);
      expect(parsed.success).toBe(false);
      expect(parsed.error?.issues.map((i) => i.message)).toContain(message);
    },
  );
});
