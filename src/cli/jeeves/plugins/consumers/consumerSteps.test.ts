/**
 * Tests for describing and executing the consumer plan steps (slice write,
 * manifest check) directly; `executePlan.consumers.test.ts` covers them
 * inside a plan.
 */

import { describe, expect, it } from 'vitest';

import { failed, fakeRunner, ok } from '../fakePorts.js';
import {
  type ConsumerStep,
  type ConsumerStepPorts,
  describeConsumerStep,
  executeConsumerStep,
} from './consumerSteps.js';

const ID = 'jeeves-alpha-openclaw';
const PATH = '/cfg/jeeves-server/config.json';

const sliceStep: ConsumerStep = {
  kind: 'consumerSliceWrite',
  write: {
    path: PATH,
    parent: 'server',
    changes: [
      { consumerId: ID, next: { key: 'secret-seed' } },
      { consumerId: 'jeeves-beta-openclaw', next: {} },
    ],
    set: [
      `consumers.${ID}: key (secret)`,
      'consumers.jeeves-beta-openclaw: $secrets',
    ],
  },
};

const checkStep: ConsumerStep = {
  kind: 'consumerManifestCheck',
  pluginId: ID,
  fields: ['pluginKey', 'otherKey'],
};

/**
 * Ports with a captured log.
 *
 * @param over - Overrides.
 * @returns The ports and the log.
 */
function ports(over: Partial<ConsumerStepPorts> = {}) {
  const log: string[] = [];
  const value: ConsumerStepPorts = {
    runner: fakeRunner().runner,
    consumerSlices: () => Promise.resolve(`${PATH}.bak-1`),
    readTextFile: () => undefined,
    log: (line) => log.push(line),
    ...over,
  };
  return { ports: value, log };
}

describe('describeConsumerStep', () => {
  it('describes a slice write without values', () => {
    expect(describeConsumerStep(sliceStep)).toEqual([
      `set in ${PATH} (values not shown; backup ${PATH}.bak-<timestamp> first, then atomic write):`,
      `  consumers.${ID}: key (secret)`,
      '  consumers.jeeves-beta-openclaw: $secrets',
    ]);
  });

  it('describes a manifest check', () => {
    expect(describeConsumerStep(checkStep)).toEqual([
      `check ${ID}'s openclaw.plugin.json configSchema declares pluginKey, otherKey (after install; skipped under --dry-run)`,
    ]);
  });
});

describe('executeConsumerStep', () => {
  it('writes the slices and logs the backup, not the values', async () => {
    const { ports: p, log } = ports();
    await executeConsumerStep(sliceStep, p);
    expect(log).toEqual([
      `set consumers.${ID}, consumers.jeeves-beta-openclaw in ${PATH} (values not shown; backup: ${PATH}.bak-1)`,
    ]);
  });

  it('runs the manifest check and logs the declared fields', async () => {
    const report = [
      {
        plugin: {
          id: ID,
          configJsonSchema: { properties: { pluginKey: {}, otherKey: {} } },
        },
      },
    ];
    const { ports: p, log } = ports({
      runner: fakeRunner({
        'openclaw plugins inspect': ok(JSON.stringify(report)),
      }).runner,
    });
    await executeConsumerStep(checkStep, p);
    expect(log).toEqual([
      `${ID}: openclaw.plugin.json declares pluginKey, otherKey`,
    ]);
  });

  it('fails the manifest check without logging success', async () => {
    const { ports: p, log } = ports({
      runner: fakeRunner({ 'openclaw plugins inspect': failed() }).runner,
    });
    await expect(executeConsumerStep(checkStep, p)).rejects.toThrow(
      /Can't check/,
    );
    expect(log).toEqual([]);
  });
});
