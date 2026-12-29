import { describe, expect, it } from 'vitest';

import { executePlan } from './executePlan.js';
import { failed, fakeRunner, fakeTempFiles, ok } from './fakePorts.js';
import { buildInstallPlan, type ResolvedTarget } from './plan.js';
import { parsePluginSpec } from './pluginSpec.js';

const WATCHER = 'plugins.entries.jeeves-watcher-openclaw';
const META = 'plugins.entries.jeeves-meta-openclaw';

const target = (spec: string, version: string): ResolvedTarget => ({
  ...parsePluginSpec(spec),
  version,
  conversationHooks: ['before_prompt_build'],
});

/** Watcher + meta install plan with configRoot resolved for both. */
const plan = () =>
  buildInstallPlan(
    [target('watcher', '1.0.0'), target('meta', '2.0.0')],
    {},
    {
      ops: [
        { path: `${WATCHER}.config.configRoot`, value: '/srv/cfg' },
        { path: `${META}.config.configRoot`, value: '/srv/cfg' },
      ],
      values: [],
      unknownPluginIds: [],
    },
  );

/** Short form of a runner call line. */
const short = (line: string): string =>
  /^openclaw (config set|plugins install|plugins inspect|gateway status)/.exec(
    line,
  )?.[1] ?? line;

const noSliceWrite = (): Promise<string> =>
  Promise.reject(new Error('must not write a parent config'));

const setup = (runner: ReturnType<typeof fakeRunner>) => {
  const log: string[] = [];
  const slept: number[] = [];
  let now = 0;
  const ctx = {
    runner: runner.runner,
    fs: {
      isDirectory: () => false,
      readPackageName: () => undefined,
      removeDir: () => undefined,
    },
    tempFiles: fakeTempFiles().files,
    consumerSlices: noSliceWrite,
    readTextFile: () => undefined,
    log: (l: string) => log.push(l),
    dryRun: false,
    clock: () => now,
    sleep: (ms: number) => {
      slept.push(ms);
      now += ms;
      return Promise.resolve();
    },
  };
  return { ctx, log, slept };
};

describe('executePlan (install plan order)', () => {
  it(
    'waits for a busy gateway between installs',
    {
      meta: {
        harm: 'broken-upgrade',
        catches:
          'The second plugin is installed while the gateway restarts from the first, so an update stops halfway.',
      },
    },
    async () => {
      const down = failed('gateway timeout after 10000ms', 1);
      const fake = fakeRunner({
        'openclaw gateway status': [ok(), ok(), down, down, ok()],
      });
      const { ctx, slept, log } = setup(fake);
      await executePlan(plan(), ctx);
      const lines = fake.lines().map(short);
      expect(lines.slice(5, 9)).toEqual([
        'gateway status',
        'gateway status',
        'gateway status',
        'plugins install',
      ]);
      expect(slept).toEqual([3_000, 2_000, 4_000]);
      expect(
        log.filter((l) => l.startsWith('OpenClaw gateway is busy')),
      ).toHaveLength(1);
    },
  );

  it(
    'stops before any install when the pre-install write fails otherwise',
    {
      meta: {
        harm: 'outage',
        catches:
          'Plugins are installed although their settings could not be written, so they start without them.',
      },
    },
    async () => {
      const fake = fakeRunner({
        'openclaw config set --batch-file': failed('invalid config', 1),
      });
      const { ctx } = setup(fake);
      await expect(executePlan(plan(), ctx)).rejects.toThrow(/exit 1/);
      expect(fake.lines().map(short)).toEqual(['gateway status', 'config set']);
    },
  );
});
