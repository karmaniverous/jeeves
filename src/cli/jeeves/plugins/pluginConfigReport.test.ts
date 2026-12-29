import { describe, expect, it } from 'vitest';

import type { ConsumerConfigResolution } from './consumers/consumerResolve.js';
import { describePluginConfig } from './pluginConfigReport.js';
import type { PluginConfigResolution } from './pluginConfigResolve.js';
import { S } from './workflowTestKit.js';

const SEED = 'a'.repeat(64);

const resolution: PluginConfigResolution = {
  ops: [],
  unknownPluginIds: ['jeeves-future-openclaw'],
  values: [
    {
      pluginId: S,
      key: 'configRoot',
      value: '/cfg',
      source: 'option',
      secret: false,
      write: true,
    },
    {
      pluginId: S,
      key: 'apiUrl',
      value: 'http://x',
      source: 'existing',
      secret: false,
      write: false,
    },
  ],
};

const consumers: ConsumerConfigResolution = {
  writes: [
    {
      path: '/cfg/jeeves-server/config.json',
      parent: 'server',
      changes: [{ consumerId: S, next: { key: SEED } }],
      set: [`consumers.${S}: key (secret)`],
    },
  ],
  ops: [],
  secrets: [SEED],
  values: [
    {
      pluginId: S,
      key: 'pluginKey',
      value: SEED,
      source: 'generated',
      secret: true,
      write: true,
    },
  ],
  checks: [],
  warnings: ['something to check'],
  notices: ['something dropped'],
};

describe('describePluginConfig', () => {
  it(
    'lists values with provenance, slice writes, warnings and notices, redacted',
    {
      meta: {
        harm: 'secrets',
        catches: 'The list of settings that the install prints shows the keys.',
      },
    },
    () => {
      const lines = describePluginConfig(resolution, consumers);
      expect(lines).toEqual([
        'Plugin config:',
        `  ${S}.configRoot = "/cfg" (option; write)`,
        `  ${S}.apiUrl = "http://x" (existing; keep)`,
        `  ${S}.pluginKey = <redacted> (generated; write)`,
        `  consumers.${S}: key (secret) (/cfg/jeeves-server/config.json; values not shown; write)`,
        '  warning: something to check',
        '  notice: something dropped',
        '  jeeves-future-openclaw: no known config schema; config left unchanged',
      ]);
      expect(lines.join('\n')).not.toContain(SEED);
    },
  );
});
