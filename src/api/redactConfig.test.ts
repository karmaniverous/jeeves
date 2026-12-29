import { describe, expect, it } from 'vitest';

import { redactConfig, REDACTED } from './redactConfig.js';

class Api {
  apiKey = 'k-api';
  port = 1934;
}

const config = {
  api: new Api(),
  keys: {
    alice: { key: 'k-alice', scopes: ['read'] },
    bob: { key: 'k-bob', scopes: ['read', 'write'] },
  },
  servers: [{ key: 's0' }, { key: 's1', port: 1 }],
  consumers: {
    'server-openclaw': {
      $secrets: ['key', 'missing'],
      key: 'k-consumer',
      label: 'kept',
    },
    other: { key: 'not-a-secret' },
  },
};

describe('redactConfig', () => {
  it(
    'returns a deep copy and never changes its input',
    {
      meta: {
        harm: 'outage',
        catches:
          'Showing the config overwrites the keys of the running service with the marker, so every key is refused.',
      },
    },
    () => {
      const before = JSON.stringify(config);
      const out = redactConfig(config, { paths: ['api.apiKey'] });
      expect(JSON.stringify(config)).toBe(before);
      expect(out.api.apiKey).toBe(REDACTED);
      expect(out).not.toBe(config);
      expect(out.keys).not.toBe(config.keys);
      expect(out.servers).not.toBe(config.servers);
      expect(out.servers[0]).not.toBe(config.servers[0]);
    },
  );
});
