import { describe, expect, it } from 'vitest';

import { pluginConfigCliOptionsSchema } from './pluginConfigInput.js';
import {
  componentOf,
  consumerSection,
  inputValue,
  optionKey,
  PLUGIN_CONFIG_FIELDS,
  PLUGIN_OPTION_FIELDS,
  pluginConfigInputSchema,
} from './pluginConfigSchema.js';

describe('descriptor table consistency', () => {
  it('has one CLI options schema key per per-plugin option', () => {
    expect(
      PLUGIN_OPTION_FIELDS.map(({ field }) => optionKey(field.option)).sort(),
    ).toEqual(Object.keys(pluginConfigCliOptionsSchema.shape).sort());
  });

  it('accepts every registered key in the config input schema', () => {
    for (const [component, fields] of Object.entries(PLUGIN_CONFIG_FIELDS)) {
      const input = Object.fromEntries(
        fields
          .filter((f) => f.key !== 'configRoot')
          .map((f) => [f.key, f.key === 'apiUrl' ? 'http://h:1' : 'v']),
      );
      expect(
        pluginConfigInputSchema.safeParse({ [component]: input }).success,
      ).toBe(true);
    }
  });

  it.each([
    ['--runner-api-url', 'runnerApiUrl'],
    ['--meta-api-url', 'metaApiUrl'],
  ])('optionKey(%s) → %s', (option, key) => {
    expect(optionKey(option)).toBe(key);
  });
});

describe('componentOf', () => {
  it.each([
    ['jeeves-watcher-openclaw', 'watcher'],
    ['jeeves-meta-openclaw', 'meta'],
    ['jeeves-future-openclaw', undefined],
    ['memory-core', undefined],
  ])('%s → %s', (id, expected) => {
    expect(componentOf(id)).toBe(expected);
  });
});

describe('inputValue', () => {
  const input = pluginConfigInputSchema.parse({
    configRoot: '/c',
    server: { apiUrl: 'http://s:1' },
    'jeeves-server-openclaw': { pluginKey: 'k' },
  });

  it('reads shared and per-component values', () => {
    expect(inputValue(input, 'runner', 'configRoot')).toBe('/c');
    expect(inputValue(input, 'server', 'apiUrl')).toBe('http://s:1');
    expect(inputValue(input, 'server', 'pluginKey')).toBeUndefined();
    expect(inputValue(input, 'meta', 'apiUrl')).toBeUndefined();
  });

  it('reads a consumer section by plugin id, empty when absent', () => {
    expect(consumerSection(input, 'jeeves-server-openclaw')).toEqual({
      pluginKey: 'k',
    });
    expect(consumerSection(input, 'jeeves-other-openclaw')).toEqual({});
  });
});
