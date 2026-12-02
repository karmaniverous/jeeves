import { describe, expect, it } from 'vitest';

import {
  markerWriteBackPaths,
  redactConfig,
  REDACTED,
  redactForResponse,
  redactionPatterns,
} from './redactConfig.js';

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
  it('redacts string values at literal and wildcard paths, over objects and arrays', () => {
    const out = redactConfig(config, {
      paths: ['api.apiKey', 'keys.*.key', 'servers.*.key'],
    });
    expect(out.api).toEqual({ apiKey: REDACTED, port: 1934 });
    expect(out.keys.alice).toEqual({ key: REDACTED, scopes: ['read'] });
    expect(out.keys.bob.key).toBe(REDACTED);
    expect(out.servers).toEqual([
      { key: REDACTED },
      { key: REDACTED, port: 1 },
    ]);
  });

  it('matches a numeric segment to an array index', () => {
    const out = redactConfig(config, { paths: ['servers.1.key'] });
    expect(out.servers).toEqual([{ key: 's0' }, { key: REDACTED, port: 1 }]);
  });

  it('leaves non-string values, missing paths and intermediate containers alone', () => {
    const out = redactConfig(config, {
      paths: [
        'api.port',
        'keys.*.scopes',
        'keys',
        'nope.deeper',
        'api.apiKey.x',
      ],
    });
    expect(out.api.port).toBe(1934);
    expect(out.keys.bob.scopes).toEqual(['read', 'write']);
    expect(out.api.apiKey).toBe('k-api');
  });

  it('always redacts the fields a consumer slice lists in $secrets, keeping the list', () => {
    for (const paths of [[], ['api.apiKey']]) {
      const out = redactConfig(config, { paths });
      expect(out.consumers['server-openclaw']).toEqual({
        $secrets: ['key', 'missing'],
        key: REDACTED,
        label: 'kept',
      });
      expect(out.consumers.other.key).toBe('not-a-secret');
    }
  });

  it('ignores malformed consumer areas and $secrets entries', () => {
    const odd = {
      consumers: {
        a: { $secrets: 'key', key: 'x' },
        b: { $secrets: [1, null, 'key'], key: 'y', '1': 'one' },
        c: null,
        d: { $secrets: { key: true }, key: 'z' },
      },
    };
    expect(redactConfig(odd, { paths: [] }).consumers).toEqual({
      a: { $secrets: 'key', key: 'x' },
      b: { $secrets: [1, null, 'key'], key: REDACTED, '1': 'one' },
      c: null,
      d: { $secrets: { key: true }, key: 'z' },
    });
    for (const consumers of [[{ $secrets: ['key'], key: 'x' }], 'x', null]) {
      expect(redactConfig({ consumers }, { paths: [] })).toEqual({ consumers });
    }
  });

  it('uses a custom marker for paths and consumer secrets alike', () => {
    const out = redactConfig(config, { paths: ['api.apiKey'], marker: '***' });
    expect(out.api.apiKey).toBe('***');
    expect(out.consumers['server-openclaw'].key).toBe('***');
  });

  it('returns a deep copy and never changes its input', () => {
    const before = JSON.stringify(config);
    const out = redactConfig(config, { paths: [] });
    expect(JSON.stringify(config)).toBe(before);
    expect(out).not.toBe(config);
    expect(out.keys).not.toBe(config.keys);
    expect(out.servers).not.toBe(config.servers);
    expect(out.servers[0]).not.toBe(config.servers[0]);
  });

  it('keeps key order and copies with JSON semantics, so JSON is unchanged when nothing matches', () => {
    const when = new Date(0);
    const value = { b: 1, a: { when, list: [1, 'x'] }, n: null };
    const out = redactConfig(value, { paths: ['a.list.*'] });
    expect(out.a.when).toBe(when.toJSON());
    expect(JSON.stringify(redactConfig(value, { paths: [] }))).toBe(
      JSON.stringify(value),
    );
    expect(redactConfig('text', { paths: [] })).toBe('text');
    expect(
      redactConfig(undefined as unknown, { paths: ['a'] }),
    ).toBeUndefined();
    const gone = { toJSON: () => undefined, apiKey: 'SECRET' };
    expect(
      redactConfig(gone as unknown, { paths: ['apiKey'] }),
    ).toBeUndefined();
    expect(redactConfig(Object.create(null) as object, { paths: [] })).toEqual(
      {},
    );
  });

  it('redacts inside class instances, as JSON serialises them (review B1)', () => {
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
    ).toBe(JSON.stringify({ nested: { api: { apiKey: REDACTED, port: 1 } } }));
  });

  it('matches JSON exactly: self-returning toJSON, keyed toJSON, boxed primitives (review 2, finding 1)', () => {
    const self = {
      toJSON() {
        return this;
      },
      apiKey: 'SECRET',
    };
    expect(() =>
      redactConfig({ self }, { paths: ['self.apiKey'] }),
    ).not.toThrow();
    expect(
      JSON.stringify(redactConfig({ self }, { paths: ['self.apiKey'] })),
    ).toBe(JSON.stringify({ self: { apiKey: REDACTED } }));
    const keyed = { a: { toJSON: (key: string) => `key:${key}` } };
    expect(redactConfig(keyed, { paths: [] })).toEqual({ a: 'key:a' });
    const boxed = {
      api: { apiKey: new String('SECRET'), port: new Number(3) },
    };
    expect(redactConfig(boxed, { paths: ['api.apiKey'] })).toEqual({
      api: { apiKey: REDACTED, port: 3 },
    });
  });

  it('keeps a raw "__proto__" key as data and redacts the rest (review B1)', () => {
    const raw: unknown = JSON.parse(
      '{"__proto__":{"apiKey":"P"},"api":{"apiKey":"SECRET"}}',
    );
    const out = redactConfig(raw, {
      paths: ['api.apiKey', '__proto__.apiKey'],
    });
    expect(JSON.stringify(out)).toBe(
      JSON.stringify(
        JSON.parse(
          `{"__proto__":{"apiKey":"${REDACTED}"},"api":{"apiKey":"${REDACTED}"}}`,
        ),
      ),
    );
    expect(Object.getPrototypeOf(out)).toBe(Object.prototype);
  });

  it.each([
    [{ paths: ['a..b'] }, /paths\.0 must be dot-separated/],
    [{ paths: [''] }, /paths\.0/],
    [{ paths: ['a.'] }, /paths\.0/],
    [{ paths: [], marker: '' }, /marker/],
    [{} as { paths: string[] }, /paths/],
    [null as unknown as { paths: string[] }, /^redact: \(options\) /],
  ])('throws a TypeError naming the field for %j', (options, message) => {
    expect(() => redactConfig({}, options)).toThrow(TypeError);
    expect(() => redactConfig({}, options)).toThrow(message);
  });
});

describe('redactionPatterns', () => {
  it('adds the $secrets of further configs', () => {
    const patterns = redactionPatterns(
      {},
      ['a'],
      [{ consumers: { x: { $secrets: ['k'] } } }],
    );
    expect(patterns).toEqual([['a'], ['consumers', 'x', 'k']]);
  });
});

describe('markerWriteBackPaths', () => {
  const options = { paths: ['keys.*.key', 'api.apiKey'] };

  it('names each redacted path whose patch value is the marker, sorted', () => {
    const patch = {
      keys: { bob: { key: REDACTED }, alice: { key: REDACTED } },
      api: { apiKey: 'new-key' },
    };
    expect(markerWriteBackPaths(patch, [], options)).toEqual([
      'keys.alice.key',
      'keys.bob.key',
    ]);
  });

  it('accepts the marker anywhere that is not redacted, and a custom marker only', () => {
    expect(
      markerWriteBackPaths(
        { note: REDACTED, api: { apiKey: 'x' } },
        [],
        options,
      ),
    ).toEqual([]);
    expect(
      markerWriteBackPaths({ api: { apiKey: REDACTED } }, [], {
        ...options,
        marker: '***',
      }),
    ).toEqual([]);
    expect(
      markerWriteBackPaths({ api: { apiKey: '***' } }, [], {
        ...options,
        marker: '***',
      }),
    ).toEqual(['api.apiKey']);
  });

  it('counts consumer $secrets from the patch or from other configs', () => {
    const inPatch = {
      consumers: { c: { $secrets: ['key'], key: REDACTED } },
    };
    expect(markerWriteBackPaths(inPatch, [], { paths: [] })).toEqual([
      'consumers.c.key',
    ]);
    const onlyValue = { consumers: { c: { key: REDACTED } } };
    expect(markerWriteBackPaths(onlyValue, [], { paths: [] })).toEqual([]);
    expect(
      markerWriteBackPaths(
        onlyValue,
        [{ consumers: { c: { $secrets: ['key'] } } }],
        { paths: [] },
      ),
    ).toEqual(['consumers.c.key']);
  });
});

describe('redactForResponse', () => {
  it('returns the config itself without an option when no slice has $secrets', () => {
    const plain = { keys: { a: { key: 'k' } }, consumers: { c: { key: 'v' } } };
    expect(redactForResponse(plain, undefined)).toBe(plain);
  });

  it('redacts consumer $secrets without an option, and paths with one', () => {
    expect(redactForResponse(config, undefined)).toMatchObject({
      api: { apiKey: 'k-api' },
      consumers: { 'server-openclaw': { key: REDACTED } },
    });
    expect(
      redactForResponse({ api: { apiKey: 'k' } }, { paths: ['api.apiKey'] }),
    ).toEqual({ api: { apiKey: REDACTED } });
  });
});
