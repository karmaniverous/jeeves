/**
 * Tests for `checkConsumerManifest`: the installed plugin's config schema
 * (from `openclaw plugins inspect`, else its `openclaw.plugin.json`) must
 * declare each secret's plugin-config field; anything unreadable fails.
 */

import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { fakeRunner, ok } from '../fakePorts.js';
import { ConsumerConfigError } from './consumerError.js';
import { checkConsumerManifest } from './manifestCheck.js';

const ID = 'jeeves-alpha-openclaw';
const INSPECT = 'openclaw plugins inspect --all --json';
const ROOT = '/ext/alpha';

/**
 * Run the check against an inspect report and a manifest file.
 *
 * @param plugin - The plugin record reported (undefined: none).
 * @param manifest - Manifest file content (undefined: unreadable).
 * @param fields - Fields to find.
 * @returns The check's promise.
 */
function check(
  plugin: Record<string, unknown> | undefined,
  manifest?: string,
  fields: string[] = ['pluginKey'],
) {
  const report = plugin ? [{ plugin: { id: ID, ...plugin } }] : [];
  const fake = fakeRunner({ [INSPECT]: ok(JSON.stringify(report)) });
  return checkConsumerManifest(fake.runner, () => manifest, ID, fields);
}

const schema = { properties: { pluginKey: { type: 'string' }, other: {} } };

describe('checkConsumerManifest', () => {
  it(
    'fails naming the fields the schema does not declare',
    {
      meta: {
        harm: 'outage',
        catches:
          "A key is written to a field that the plugin does not declare, which makes OpenClaw's whole config invalid.",
      },
    },
    async () => {
      const result = check({ configJsonSchema: schema }, undefined, [
        'pluginKey',
        'aKey',
        'bKey',
      ]);
      await expect(result).rejects.toThrow(
        new ConsumerConfigError(
          `${ID}'s openclaw.plugin.json configSchema does not declare aKey, bKey, which its jeeves.consumerConfig secrets are written to. No plugin config was written; the parent slice stays. Re-run once fixed.`,
        ),
      );
    },
  );

  const manifestPath = join(ROOT, 'openclaw.plugin.json');

  it.each<
    [string, Record<string, unknown> | undefined, string | undefined, string]
  >([
    [
      'the plugin is not reported',
      undefined,
      undefined,
      `OpenClaw does not report ${ID} as installed`,
    ],
    [
      'the manifest file is unreadable',
      { rootDir: ROOT },
      undefined,
      `${manifestPath} can't be read`,
    ],
    [
      'the manifest has no configSchema',
      { rootDir: ROOT },
      '{}',
      'its configSchema has no properties',
    ],
  ])(
    'fails, saying why, when %s',
    {
      meta: {
        harm: 'outage',
        catches:
          "A check that could not be made counts as passed, and the key then makes OpenClaw's config invalid.",
      },
    },
    async (_name, plugin, manifest, why) => {
      const result = check(plugin, manifest);
      await expect(result).rejects.toThrow(
        new ConsumerConfigError(
          `Can't check ${ID}'s openclaw.plugin.json configSchema after install: ${why}. No plugin config was written; the parent slice stays. Re-run once fixed.`,
        ),
      );
    },
  );
});
