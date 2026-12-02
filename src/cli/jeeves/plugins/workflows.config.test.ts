import { describe, expect, it } from 'vitest';

import { ok } from './fakePorts.js';
import {
  MissingPluginConfigError,
  type PluginConfigRequest,
} from './pluginConfigResolve.js';
import { parsePluginSpecs } from './pluginSpec.js';
import { installPlugins } from './workflows.js';
import { mutating, S, setupWorkflow, SPKG, W } from './workflowTestKit.js';

const PLUGINS = JSON.stringify({
  entries: {
    [W]: { enabled: true, config: { apiUrl: 'http://127.0.0.1:1936' } },
  },
});

describe('installPlugins with plugin config', () => {
  const request = (
    over: Partial<PluginConfigRequest> = {},
  ): PluginConfigRequest => ({
    options: { configRoot: '/srv/cfg' },
    file: {},
    readTextFile: () => undefined,
    generateSecret: () => {
      throw new Error('must not generate');
    },
    ...over,
  });

  it('writes all plugin config and hook access in one batch before the installs, preserving unrelated keys', async () => {
    const { fake, temp, log, sliceWrites, deps } = setupWorkflow({
      'openclaw config get plugins': ok(PLUGINS),
    });
    await installPlugins(deps, parsePluginSpecs(['watcher', 'server']), {
      configRequest: request(),
    });

    const kinds = fake
      .lines()
      .filter((l) => / (config set|plugins install|plugins inspect) /.test(l))
      .map(
        (l) => / (config set|plugins install|plugins inspect) /.exec(l)?.[1],
      );
    expect(kinds).toEqual([
      'plugins inspect', // installed-plugin state
      'config set',
      'plugins install',
      'plugins inspect',
      'plugins install',
      'plugins inspect',
    ]);
    expect(temp.written).toHaveLength(1);
    expect(temp.batch(0)).toEqual([
      { path: `plugins.entries.${W}.config.configRoot`, value: '/srv/cfg' },
      { path: `plugins.entries.${S}.config.configRoot`, value: '/srv/cfg' },
      {
        path: `plugins.entries.${S}.config.apiUrl`,
        value: 'http://127.0.0.1:1934',
      },
      {
        path: `plugins.entries.${W}.hooks.allowConversationAccess`,
        value: true,
      },
    ]);
    // A server plugin without a declaration gets no key and the Q16 warning.
    expect(sliceWrites).toEqual([]);
    expect(log.join('\n')).toContain(
      `${SPKG}@0.14.0 declares no jeeves.consumerConfig`,
    );
  });

  it('dry run prints computed config and changes nothing', async () => {
    const { fake, temp, log, sliceWrites, deps } = setupWorkflow(
      { 'openclaw config get plugins': ok('{}') },
      {},
      true,
    );
    await installPlugins(deps, parsePluginSpecs(['server']), {
      configRequest: request(),
    });
    expect(mutating(fake.lines())).toEqual([]);
    expect(temp.written).toEqual([]);
    expect(sliceWrites).toEqual([]);
    expect(log).toContain(`  ${S}.configRoot = "/srv/cfg" (option; write)`);
    expect(
      log.some((l) => l.startsWith('[dry-run]   batch file content: [')),
    ).toBe(true);
  });

  it('fails on missing required config before any mutation', async () => {
    const { fake, deps } = setupWorkflow({
      'openclaw config get plugins': ok('{}'),
    });
    await expect(
      installPlugins(deps, parsePluginSpecs(['server']), {
        configRequest: request({ options: {} }),
      }),
    ).rejects.toBeInstanceOf(MissingPluginConfigError);
    expect(mutating(fake.lines())).toEqual([]);
  });

  it('fills in missing config for a plugin whose install is skipped', async () => {
    const { fake, temp, deps } = setupWorkflow({
      'openclaw config get plugins': ok(
        JSON.stringify({
          entries: { [S]: { config: { configRoot: '/srv/cfg' } } },
        }),
      ),
      'openclaw plugins inspect --all --json': ok(
        JSON.stringify([
          {
            plugin: { id: S, version: '0.14.0' },
            install: {
              source: 'npm',
              resolvedName: SPKG,
              resolvedVersion: '0.14.0',
            },
          },
        ]),
      ),
    });
    await installPlugins(deps, parsePluginSpecs(['server']), {
      configRequest: request({ options: {} }),
    });
    expect(mutating(fake.lines()).some((l) => l.includes('install'))).toBe(
      false,
    );
    expect(temp.batch()).toEqual([
      {
        path: `plugins.entries.${S}.config.apiUrl`,
        value: 'http://127.0.0.1:1934',
      },
    ]);
  });
});
