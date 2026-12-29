import { describe, expect, it } from 'vitest';

import { redactConfig, REDACTED } from './redactConfig.js';

const config = {
  api: { apiKey: 'k-api', port: 1934 },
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
      const out = redactConfig(config, { paths: [] });
      expect(JSON.stringify(config)).toBe(before);
      expect(out).not.toBe(config);
      expect(out.keys).not.toBe(config.keys);
      expect(out.servers).not.toBe(config.servers);
      expect(out.servers[0]).not.toBe(config.servers[0]);
    },
  );

  it(
    'redacts inside class instances, as JSON serialises them (review B1)',
    {
      meta: {
        harm: 'secrets',
        catches:
          'A value inside a class instance is copied as it is, with its key readable.',
      },
    },
    () => {
      class Api {
        apiKey = 'SECRET';
        port = 1;
      }
      class Cfg {
        api = new Api();
      }
      expect(
        JSON.stringify(redactConfig(new Cfg(), { paths: ['api.apiKey'] })),
      ).toBe(JSON.stringify({ api: { apiKey: REDACTED, port: 1 } }));
      expect(
        JSON.stringify(
          redactConfig({ nested: new Cfg() }, { paths: ['nested.api.apiKey'] }),
        ),
      ).toBe(
        JSON.stringify({ nested: { api: { apiKey: REDACTED, port: 1 } } }),
      );
    },
  );
});
