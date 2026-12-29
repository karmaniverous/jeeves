import { describe, expect, it } from 'vitest';

import { type ConsumerConfigs, consumersSchema } from './consumers.js';

describe('consumersSchema', () => {
  it(
    'keeps $secrets and every other slice field',
    {
      meta: {
        harm: 'secrets',
        catches:
          "The list of a consumer's secret fields is dropped from the parsed config, so nothing hides them.",
      },
    },
    () => {
      const value: ConsumerConfigs = {
        'jeeves-server-openclaw': { $secrets: ['key'], key: 's', n: 1 },
        other: {},
      };
      expect(consumersSchema.parse(value)).toEqual(value);
    },
  );
});
