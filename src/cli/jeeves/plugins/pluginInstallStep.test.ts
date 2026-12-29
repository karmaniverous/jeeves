import { describe, expect, it } from 'vitest';

import { CommandFailedError } from './commandRunner.js';
import { type CommandResult } from './commandRunner.js';
import { failed, fakeRunner, ok } from './fakePorts.js';
import { DEFAULT_GATEWAY_WAIT, type GatewayWaitPorts } from './gatewayWait.js';
import { type GatewayTracker, runPluginInstall } from './pluginInstallStep.js';

const META = {
  pluginId: 'jeeves-meta-openclaw',
  packageName: '@karmaniverous/jeeves-meta-openclaw',
  version: '2.0.0',
};
const INSTALL =
  'openclaw plugins install npm:@karmaniverous/jeeves-meta-openclaw';
const PROBE = 'openclaw gateway status';
const LIST = 'openclaw plugins list --json';

const DISCONNECT = failed(
  '[state-migrations] Plugin "jeeves-meta-openclaw" data/settings upgrade is unfinished ... status=pending\ngateway closed (1006): abnormal closure',
);

const listing = (entry?: Record<string, unknown>): CommandResult =>
  ok(
    JSON.stringify({ plugins: entry ? [{ id: META.pluginId, ...entry }] : [] }),
  );

const setup = (script: Parameters<typeof fakeRunner>[0]) => {
  const fake = fakeRunner(script);
  const log: string[] = [];
  const slept: number[] = [];
  let now = 0;
  const ports: GatewayWaitPorts = {
    runner: fake.runner,
    log: (l) => log.push(l),
    clock: () => now,
    sleep: (ms) => {
      slept.push(ms);
      now += ms;
      return Promise.resolve();
    },
    policy: DEFAULT_GATEWAY_WAIT,
  };
  const gateway: GatewayTracker = { present: true, reloadPending: false };
  return { fake, log, slept, ports, gateway, elapsed: () => now };
};

const short = (l: string): string =>
  l.startsWith(PROBE)
    ? 'probe'
    : l.startsWith(INSTALL)
      ? 'install'
      : l.startsWith(LIST)
        ? 'list'
        : l;

describe('runPluginInstall', () => {
  it(
    'disconnect, then verified: waits for the gateway, verifies, warns and continues',
    {
      meta: {
        harm: 'broken-upgrade',
        catches:
          'An install that worked counts as failed because the gateway restarted during it, and the update stops halfway.',
      },
    },
    async () => {
      const { fake, log, slept, ports, gateway } = setup({
        [INSTALL]: DISCONNECT,
        [PROBE]: [ok(), failed('timeout'), failed('timeout'), ok()],
        [LIST]: listing({ version: '2.0.0', enabled: true, status: 'loaded' }),
      });
      await runPluginInstall(ports, gateway, META);
      expect(fake.lines().map(short)).toEqual([
        'probe',
        'install',
        'probe',
        'probe',
        'probe',
        'list',
      ]);
      expect(slept).toEqual([2_000, 4_000]);
      expect(log.at(-1)).toBe(
        'warning: jeeves-meta-openclaw@2.0.0 is installed and enabled although its install lost the gateway connection; continuing',
      );
    },
  );

  it(
    'disconnect, plugin missing: fails naming the plugin',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'An install that lost its connection counts as done although the plugin is not there.',
      },
    },
    async () => {
      const { ports, gateway, elapsed } = setup({
        [INSTALL]: DISCONNECT,
        [LIST]: listing(),
      });
      const error = await runPluginInstall(ports, gateway, META).catch(
        (e: unknown) => e,
      );
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toMatch(
        /^Installing jeeves-meta-openclaw@2\.0\.0 lost its OpenClaw gateway connection and could not be verified after 180s: plugin not installed\./,
      );
      expect((error as Error).cause).toBeInstanceOf(CommandFailedError);
      expect(elapsed()).toBe(DEFAULT_GATEWAY_WAIT.budgetMs);
    },
  );
});
