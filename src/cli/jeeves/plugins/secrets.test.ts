import { describe, expect, it } from 'vitest';

import {
  generatePluginKey,
  redactSecrets,
  SECRET_PLACEHOLDER,
} from './secrets.js';

describe('generatePluginKey', () => {
  it('returns 64 random hex characters', () => {
    const a = generatePluginKey();
    const b = generatePluginKey();
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toBe(b);
  });
});

describe('redactSecrets', () => {
  it('replaces every occurrence of every secret', () => {
    expect(redactSecrets('k=abc; again abc; x=def', ['abc', 'def'])).toBe(
      `k=${SECRET_PLACEHOLDER}; again ${SECRET_PLACEHOLDER}; x=${SECRET_PLACEHOLDER}`,
    );
  });

  it('also replaces the JSON-escaped form of a secret', () => {
    const secret = 'a"b\\c\n';
    const json = JSON.stringify({ key: secret, again: secret });
    expect(redactSecrets(`${json} raw=${secret}`, [secret])).toBe(
      `{"key":"${SECRET_PLACEHOLDER}","again":"${SECRET_PLACEHOLDER}"} raw=${SECRET_PLACEHOLDER}`,
    );
  });

  it('ignores empty secrets and no secrets', () => {
    expect(redactSecrets('plain', [''])).toBe('plain');
    expect(redactSecrets('plain')).toBe('plain');
  });
});
