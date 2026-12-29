/**
 * Idempotent installs (skip when the exact version is installed,
 * --force-reinstall) and declared conversation hooks.
 */

import { describe, expect, it } from 'vitest';

import { ok } from './fakePorts.js';
import { parsePluginSpecs } from './pluginSpec.js';
import { installPlugins } from './workflows.js';
import {
  legacy,
  mutating,
  npmRecord,
  R,
  RPKG,
  setupWorkflow,
  W,
  WPKG,
} from './workflowTestKit.js';

const inspect = (...entries: unknown[]) => ({
  'openclaw plugins inspect --all --json': ok(JSON.stringify(entries)),
  'openclaw config get plugins': ok('{}'),
});

const installs = (lines: string[]) =>
  mutating(lines).filter((l) => l.includes(' plugins install '));

describe('installPlugins: already installed', () => {
  const targets = parsePluginSpecs(['watcher', 'runner']);

  it(
    'skips plugins installed from npm at the exact version but still grants hook access',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'A plugin that is up to date is not allowed to run its hook, so its rules never reach the agent.',
      },
    },
    async () => {
      const { fake, temp, log, deps } = setupWorkflow(
        inspect(npmRecord(W, WPKG, '0.16.0'), npmRecord(R, RPKG, '0.8.0')),
      );
      const { resolved } = await installPlugins(deps, targets);
      expect(resolved.map((t) => t.installed === true)).toEqual([true, false]);
      expect(installs(fake.lines())).toEqual([
        `openclaw plugins install npm:${RPKG}@0.9.0 --pin --accept-capabilities --force`,
      ]);
      expect(temp.batch()).toEqual([
        {
          path: `plugins.entries.${W}.hooks.allowConversationAccess`,
          value: true,
        },
      ]);
      expect(log).toContain(
        `  ${WPKG}@0.16.0 (already installed; install skipped; conversation hooks: before_prompt_build)`,
      );
    },
  );

  it(
    'reinstalls when a legacy copy is still present',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'An old copy of the plugin stays in place and keeps running instead of the new one.',
      },
    },
    async () => {
      const { fake, removed, deps } = setupWorkflow(
        inspect(npmRecord(W, WPKG, '0.16.0')),
        { [legacy(W)]: WPKG },
      );
      await installPlugins(deps, parsePluginSpecs(['watcher']));
      expect(installs(fake.lines())).toHaveLength(1);
      expect(removed).toEqual([legacy(W)]);
    },
  );
});
