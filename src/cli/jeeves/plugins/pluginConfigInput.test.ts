import { describe, expect, it } from 'vitest';

import { loadPluginConfigFile } from './pluginConfigInput.js';

describe('loadPluginConfigFile', () => {
  it.each([
    ['section', { watchers: { apiUrl: 'http://w:1' } }],
    ['field', { watcher: { apiURL: 'http://w:1' } }],
  ])(
    'refuses a misspelled %s',
    {
      meta: {
        harm: 'silent-failure',
        catches: 'A misspelled setting is ignored, and nothing says so.',
      },
    },
    (_, input) => {
      expect(() =>
        loadPluginConfigFile('p.json', () => JSON.stringify(input)),
      ).toThrow('Unrecognized key');
    },
  );
});
