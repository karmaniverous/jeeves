import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  loadPluginConfigFile,
  pluginConfigFromOptions,
} from './pluginConfigInput.js';

describe('pluginConfigFromOptions', () => {
  it('collects only passed options into the input shape', () => {
    expect(
      pluginConfigFromOptions(
        { watcherApiUrl: 'http://127.0.0.1:2000', serverApiUrl: 'http://s:1' },
        'cfg',
      ),
    ).toEqual({
      configRoot: resolve('cfg'),
      watcher: { apiUrl: 'http://127.0.0.1:2000' },
      server: { apiUrl: 'http://s:1' },
    });
    expect(pluginConfigFromOptions({})).toEqual({});
  });

  it('rejects an invalid URL', () => {
    expect(() => pluginConfigFromOptions({ runnerApiUrl: 'nope' })).toThrow(
      /Invalid plugin config options[\s\S]*runner\.apiUrl/,
    );
  });
});

describe('loadPluginConfigFile', () => {
  const load = (text: string) => loadPluginConfigFile('p.json', () => text);

  it('validates and normalizes a file', () => {
    expect(
      load(
        JSON.stringify({
          $schema: 'x',
          configRoot: '/srv/cfg',
          meta: { apiUrl: 'https://meta.local' },
        }),
      ),
    ).toMatchObject({
      configRoot: resolve('/srv/cfg'),
      meta: { apiUrl: 'https://meta.local' },
    });
  });

  it('rejects keys the plugin schemas do not allow', () => {
    expect(() => load('{"watcher":{"pluginKey":"x"}}')).toThrow(
      /Invalid --plugin-config p\.json/,
    );
    // server.pluginKey was removed in 0.13: secrets go under the consumer.
    expect(() => load('{"server":{"pluginKey":"x"}}')).toThrow(
      /Invalid --plugin-config/,
    );
    expect(() => load('{"other":{}}')).toThrow(/Unrecognized key: "other"/);
  });

  it('accepts consumer sections keyed by plugin id (Q15)', () => {
    expect(
      load(
        JSON.stringify({
          'jeeves-server-openclaw': { pluginKey: 'a' },
          'jeeves-other-openclaw': { pluginKey: 'b' },
        }),
      ),
    ).toEqual({
      'jeeves-server-openclaw': { pluginKey: 'a' },
      'jeeves-other-openclaw': { pluginKey: 'b' },
    });
  });

  it.each([
    ['a non-string value', { 'jeeves-x-openclaw': { k: 1 } }],
    ['an empty value', { 'jeeves-x-openclaw': { k: '' } }],
    ['a non-object section', { 'jeeves-x-openclaw': 'k' }],
  ])('rejects a consumer section with %s', (_label, value) => {
    expect(() => load(JSON.stringify(value))).toThrow(
      /must map plugin-config field names to non-empty strings/,
    );
  });

  it('reports unreadable JSON', () => {
    expect(() => load('{nope')).toThrow(/Cannot read --plugin-config p\.json/);
  });
});
