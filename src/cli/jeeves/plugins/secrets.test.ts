import { describe, expect, it } from 'vitest';

import { redactSecrets, SECRET_PLACEHOLDER } from './secrets.js';

describe('redactSecrets', () => {
  it(
    'also replaces the JSON-escaped form of a secret',
    {
      meta: {
        harm: 'secrets',
        catches:
          'A key with a quote or a backslash is printed, because its JSON form differs from the key.',
      },
    },
    () => {
      const secret = 'a"b\\c\n';
      const json = JSON.stringify({ key: secret, again: secret });
      expect(redactSecrets(`${json} raw=${secret}`, [secret])).toBe(
        `{"key":"${SECRET_PLACEHOLDER}","again":"${SECRET_PLACEHOLDER}"} raw=${SECRET_PLACEHOLDER}`,
      );
    },
  );
});
