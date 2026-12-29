import { describe, expect, it } from 'vitest';

import { CommandFailedError } from './commandRunner.js';
import { failed, ok } from './fakePorts.js';
import { uninstallPlugins } from './workflows.js';
import {
  BATCH_PREFIX,
  legacy,
  mutating,
  setupWorkflow,
  W,
  WPKG,
} from './workflowTestKit.js';

const PLUGINS = JSON.stringify({
  entries: {
    [W]: { enabled: true, config: { apiUrl: 'http://127.0.0.1:1936' } },
    'memory-core': { enabled: true },
  },
  load: { paths: ['/opt/x'] },
});

describe('uninstallPlugins', () => {
  const after = JSON.stringify({ entries: { [W]: { enabled: false } } });

  it(
    'uninstalls every configured Jeeves plugin, removes legacy copies, then repairs the S1 leftovers',
    {
      meta: {
        harm: 'data-loss',
        catches:
          "An uninstall removes another plugin, or loses the user's own plugin folders from the config.",
      },
    },
    async () => {
      const { fake, temp, removed, deps } = setupWorkflow(
        { 'openclaw config get plugins': [ok(PLUGINS), ok(after)] },
        { [legacy(W)]: WPKG },
      );
      await expect(uninstallPlugins(deps)).resolves.toEqual([W]);
      const lines = mutating(fake.lines());
      expect(lines.slice(0, 2)).toEqual([
        `openclaw plugins uninstall ${W} --force`,
        `openclaw config unset plugins.entries.${W}`,
      ]);
      expect(lines[2].startsWith(BATCH_PREFIX)).toBe(true);
      expect(temp.batch()).toEqual([
        { path: 'plugins.load', value: { paths: ['/opt/x'] } },
      ]);
      expect(removed).toEqual([legacy(W)]);
    },
  );

  it(
    'propagates an uninstall failure before any repair',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'uninstall reports success although a plugin is still installed.',
      },
    },
    async () => {
      const { fake, deps } = setupWorkflow({
        'openclaw config get plugins': ok(PLUGINS),
        'openclaw plugins uninstall': failed('not installed'),
      });
      await expect(uninstallPlugins(deps)).rejects.toBeInstanceOf(
        CommandFailedError,
      );
      expect(fake.lines().some((l) => l.includes('config unset'))).toBe(false);
    },
  );

  it(
    'fails when openclaw itself fails',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'uninstall takes a broken OpenClaw for one that is not installed, and reports success with the plugins still there.',
      },
    },
    async () => {
      const { deps } = setupWorkflow({ 'openclaw --version': failed('boom') });
      await expect(uninstallPlugins(deps)).rejects.toBeInstanceOf(
        CommandFailedError,
      );
    },
  );
});
