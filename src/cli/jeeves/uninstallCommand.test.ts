/**
 * Tests for `jeeves uninstall`: a dry run changes nothing, and a failed step
 * is not lost. Child processes are faked; no OpenClaw is touched.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { Command } from '@commander-js/extra-typings';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SOUL_MARKERS } from '../../constants/index.js';
import { useConsoleCapture } from '../../test/cliHarness.js';
import { useTempDir } from '../../test/tempDir.js';
import { fakeRunner, ok } from './plugins/fakePorts.js';
import type * as PluginDepsModule from './plugins/pluginDeps.js';
import { type CommandTestPorts, W } from './plugins/workflowTestKit.js';
import { registerUninstallCommand } from './uninstallCommand.js';

const skillsMock = vi.hoisted(() =>
  vi.fn(() => Promise.resolve({ exitCode: 0, changed: false })),
);
vi.mock('./skills/skillsCommand.js', () => ({
  runSkillsCommand: skillsMock,
}));

const state = vi.hoisted((): CommandTestPorts => ({}));

vi.mock('./plugins/pluginDeps.js', async (importOriginal) => {
  const actual = await importOriginal<typeof PluginDepsModule>();
  const { commandWorkflowDeps } = await import('./plugins/workflowTestKit.js');
  return {
    ...actual,
    createPluginWorkflowDeps: (dryRun: boolean) =>
      commandWorkflowDeps(
        state,
        () =>
          Promise.reject(new Error('uninstall never writes a parent config')),
        () => undefined,
        dryRun,
      ),
  };
});

vi.mock('../../plugin/http.js', () => ({
  fetchWithTimeout: () => Promise.reject(new Error('offline')),
}));

describe('jeeves uninstall', () => {
  const tempDir = useTempDir('jeeves-uninstall-cmd-');
  const out = useConsoleCapture();
  let dir: string;
  let ws: string;
  const soul = [
    'Mine.',
    '',
    `<!-- ${SOUL_MARKERS.begin} | core:1.0.0 | 2026-09-01T00:00:00Z -->`,
    'x',
    `<!-- ${SOUL_MARKERS.end} -->`,
  ].join('\n');

  beforeEach(() => {
    dir = tempDir();
    ws = join(dir, 'ws');
    mkdirSync(ws, { recursive: true });
    writeFileSync(join(ws, 'SOUL.md'), soul);
    mkdirSync(join(dir, 'cfg', 'jeeves-core'), { recursive: true });
    writeFileSync(schemaFile(), '{}');
    state.fake = fakeRunner({
      'openclaw --version': ok('OpenClaw 2026.9.6'),
      'openclaw config get plugins': [
        ok(JSON.stringify({ entries: { [W]: { enabled: true } } })),
        ok(JSON.stringify({ entries: { [W]: { enabled: false } } })),
      ],
    });
  });

  const schemaFile = () =>
    join(dir, 'cfg', 'jeeves-core', 'config.schema.json');

  const run = async (...args: string[]) => {
    const program = new Command().exitOverride();
    registerUninstallCommand(program);
    await program.parseAsync(
      ['uninstall', '-w', ws, '-c', join(dir, 'cfg'), ...args],
      { from: 'user' },
    );
  };
  const mutations = () =>
    (state.fake?.lines() ?? []).filter((l) =>
      / plugins uninstall | config (set|unset) /.test(` ${l} `),
    );

  it(
    'dry run shows the plugin removal and changes nothing',
    {
      meta: {
        harm: 'unwanted-run',
        catches:
          "uninstall --dry-run removes a plugin or changes the user's files.",
      },
    },
    async () => {
      await run('--dry-run');
      expect(skillsMock).toHaveBeenLastCalledWith('uninstall', {
        dryRun: true,
      });
      expect(readFileSync(join(ws, 'SOUL.md'), 'utf-8')).toBe(soul);
      expect(existsSync(schemaFile())).toBe(true);
      expect(mutations()).toEqual([]);
      expect(out).toContain(
        `[dry-run] openclaw plugins uninstall ${W} --force`,
      );
      expect(out).toContain(
        `[dry-run] if left as {"enabled":false}: openclaw config unset plugins.entries.${W}`,
      );
      expect(out).toContain('Dry run complete. Nothing was changed.');
    },
  );

  it(
    'exits non-zero when the skills step fails',
    {
      meta: {
        harm: 'silent-failure',
        catches: 'uninstall exits with 0 although the skills are still wired.',
      },
    },
    async () => {
      skillsMock.mockResolvedValueOnce({ exitCode: 1, changed: false });
      await run();
      expect(process.exitCode).toBe(1);
      process.exitCode = undefined;
    },
  );
});
