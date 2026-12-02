/**
 * Tests for `jeeves uninstall` wiring: plain uninstall also removes the
 * Jeeves plugins (with the post-uninstall repair); dry run shows it all and
 * changes nothing. Child processes are faked; no OpenClaw is touched.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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

const responding = vi.hoisted(() => new Set<string>());
vi.mock('../../plugin/http.js', () => ({
  fetchWithTimeout: (url: string) =>
    [...responding].some((port) => url.includes(`:${port}/`))
      ? Promise.resolve(new Response('{}'))
      : Promise.reject(new Error('offline')),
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
    state.fake = fakeRunner({
      'openclaw --version': ok('OpenClaw 2026.9.6'),
      'openclaw config get plugins': [
        ok(JSON.stringify({ entries: { [W]: { enabled: true } } })),
        ok(JSON.stringify({ entries: { [W]: { enabled: false } } })),
      ],
    });
  });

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

  it('removes managed blocks and the Jeeves plugins without any flag', async () => {
    await run();
    expect(skillsMock).toHaveBeenLastCalledWith('uninstall', { dryRun: false });
    expect(readFileSync(join(ws, 'SOUL.md'), 'utf-8')).toBe('Mine.\n');
    expect(mutations()).toEqual([
      `openclaw plugins uninstall ${W} --force`,
      `openclaw config unset plugins.entries.${W}`,
    ]);
    expect(out.some((l) => l.includes('Restart the gateway'))).toBe(true);
  });

  it('leaves a consumer slice in place and names it (spec 5.8)', async () => {
    const parent = join(dir, 'cfg', 'jeeves-server');
    mkdirSync(parent, { recursive: true });
    const config = JSON.stringify({ consumers: { [W]: { key: 'k' } } });
    writeFileSync(join(parent, 'config.json'), config);
    await run();
    expect(readFileSync(join(parent, 'config.json'), 'utf-8')).toBe(config);
    expect(out).toContain(
      `  Notice: consumers.${W} in ${join(parent, 'config.json')} was left in place; remove it there if it is no longer needed.`,
    );
  });

  it('dry run shows the plugin removal and changes nothing', async () => {
    await run('--dry-run');
    expect(skillsMock).toHaveBeenLastCalledWith('uninstall', { dryRun: true });
    expect(readFileSync(join(ws, 'SOUL.md'), 'utf-8')).toBe(soul);
    expect(mutations()).toEqual([]);
    expect(out).toContain(`[dry-run] openclaw plugins uninstall ${W} --force`);
    expect(out).toContain(
      `[dry-run] if left as {"enabled":false}: openclaw config unset plugins.entries.${W}`,
    );
    expect(out).toContain('Dry run complete. Nothing was changed.');
  });

  it('warns about platform services that still respond', async () => {
    responding.add('1936'); // watcher
    try {
      await run();
    } finally {
      responding.clear();
    }
    const i = out.indexOf('⚠️  The following services are still responding:');
    expect(i).toBeGreaterThan(-1);
    expect(out.slice(i + 1, i + 3)).toEqual([
      '    - watcher',
      '   Consider stopping them before fully removing Jeeves.',
    ]);
  });

  it('prints no restart notice when no plugin was removed', async () => {
    state.fake = fakeRunner({
      'openclaw --version': ok('OpenClaw 2026.9.6'),
      'openclaw config get plugins': ok('{}'),
    });
    await run();
    expect(mutations()).toEqual([]);
    expect(out.some((l) => l.includes('Restart the gateway'))).toBe(false);
    expect(out.some((l) => l.includes('still responding'))).toBe(false);
    expect(out.at(-1)).toBe(
      '✅ Jeeves platform artifacts and plugins removed.',
    );
  });

  it('rejects the removed --plugins option', async () => {
    const program = new Command().exitOverride();
    program.configureOutput({ writeErr: () => undefined });
    registerUninstallCommand(program);
    program.commands.forEach((c) => {
      c.exitOverride().configureOutput({ writeErr: () => undefined });
    });
    await expect(
      program.parseAsync(['uninstall', '-w', ws, '--plugins'], {
        from: 'user',
      }),
    ).rejects.toThrow(/unknown option/);
  });
});
