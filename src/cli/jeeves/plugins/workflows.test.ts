import { describe, expect, it } from 'vitest';

import { CommandFailedError } from './commandRunner.js';
import { failed, ok } from './fakePorts.js';
import { parsePluginSpecs } from './pluginSpec.js';
import { installPlugins } from './workflows.js';
import { legacy, mutating, setupWorkflow, W, WPKG } from './workflowTestKit.js';

const PLUGINS = JSON.stringify({
  entries: {
    [W]: { enabled: true, config: { apiUrl: 'http://127.0.0.1:1936' } },
  },
  load: { paths: ['/opt/x'] },
});

describe('installPlugins', () => {
  const targets = parsePluginSpecs(['watcher', 'runner@^0.9']);

  it(
    'stops at the first failing openclaw command',
    {
      meta: {
        harm: 'outage',
        catches:
          'The old copy of a plugin is removed although the new one failed to install.',
      },
    },
    async () => {
      const { fake, removed, deps } = setupWorkflow(
        {
          'openclaw config get plugins': ok(PLUGINS),
          [`openclaw plugins install npm:${WPKG}`]: failed(
            'install policy blocked',
          ),
        },
        { [legacy(W)]: WPKG },
      );
      await expect(installPlugins(deps, targets)).rejects.toBeInstanceOf(
        CommandFailedError,
      );
      // The pre-install batch, then the failing install; nothing after it.
      expect(mutating(fake.lines())).toHaveLength(2);
      expect(removed).toEqual([]);
    },
  );
});
