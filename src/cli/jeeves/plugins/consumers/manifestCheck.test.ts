/**
 * Tests for `checkConsumerManifest`: the installed plugin's config schema
 * (from `openclaw plugins inspect`, else its `openclaw.plugin.json`) must
 * declare each secret's plugin-config field; anything unreadable fails.
 */

import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { failed, fakeRunner, ok } from '../fakePorts.js';
import { ConsumerConfigError } from './consumerError.js';
import { checkConsumerManifest } from './manifestCheck.js';
import type { ReadTextFile } from './parentConfig.js';

const ID = 'jeeves-alpha-openclaw';
const INSPECT = 'openclaw plugins inspect --all --json';
const ROOT = '/ext/alpha';

/**
 * Run the check against an inspect report and a manifest file.
 *
 * @param plugin - The plugin record reported (undefined: none).
 * @param manifest - Manifest file content (undefined: unreadable).
 * @param fields - Fields to find.
 * @returns The check's promise and the reader spy.
 */
function check(
  plugin: Record<string, unknown> | undefined,
  manifest?: string,
  fields: string[] = ['pluginKey'],
) {
  const report = plugin ? [{ plugin: { id: ID, ...plugin } }] : [];
  const fake = fakeRunner({ [INSPECT]: ok(JSON.stringify(report)) });
  const readText = vi.fn<ReadTextFile>(() => manifest);
  return {
    result: checkConsumerManifest(fake.runner, readText, ID, fields),
    readText,
  };
}

const schema = { properties: { pluginKey: { type: 'string' }, other: {} } };

describe('checkConsumerManifest', () => {
  it('passes when the reported schema declares the fields', async () => {
    const { result, readText } = check({ configJsonSchema: schema });
    await expect(result).resolves.toBeUndefined();
    expect(readText).not.toHaveBeenCalled();
  });

  it('falls back to openclaw.plugin.json in the root dir', async () => {
    const { result, readText } = check(
      { rootDir: ROOT },
      JSON.stringify({ configSchema: schema }),
      ['pluginKey', 'other'],
    );
    await expect(result).resolves.toBeUndefined();
    expect(readText).toHaveBeenCalledWith(join(ROOT, 'openclaw.plugin.json'));
  });

  it('fails naming the fields the schema does not declare', async () => {
    const { result } = check({ configJsonSchema: schema }, undefined, [
      'pluginKey',
      'aKey',
      'bKey',
    ]);
    await expect(result).rejects.toThrow(
      new ConsumerConfigError(
        `${ID}'s openclaw.plugin.json configSchema does not declare aKey, bKey, which its jeeves.consumerConfig secrets are written to. No plugin config was written; the parent slice stays. Re-run once fixed.`,
      ),
    );
  });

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
      'there is no schema and no root dir',
      {},
      undefined,
      'its inspect record has neither configJsonSchema nor rootDir',
    ],
    [
      'the schema has no properties',
      { configJsonSchema: {} },
      undefined,
      'its configSchema has no properties',
    ],
    [
      'the manifest file is unreadable',
      { rootDir: ROOT },
      undefined,
      `${manifestPath} can't be read`,
    ],
    [
      'the manifest file is not JSON',
      { rootDir: ROOT },
      '{',
      `${manifestPath} is not a JSON object`,
    ],
    [
      'the manifest file is not an object',
      { rootDir: ROOT },
      '[]',
      `${manifestPath} is not a JSON object`,
    ],
    [
      'the manifest has no configSchema',
      { rootDir: ROOT },
      '{}',
      'its configSchema has no properties',
    ],
  ])(
    'fails, saying why, when %s (review 1)',
    async (_name, plugin, manifest, why) => {
      const { result } = check(plugin, manifest);
      await expect(result).rejects.toThrow(
        new ConsumerConfigError(
          `Can't check ${ID}'s openclaw.plugin.json configSchema after install: ${why}. No plugin config was written; the parent slice stays. Re-run once fixed.`,
        ),
      );
    },
  );

  it('fails with the reason when inspect fails', async () => {
    const fake = fakeRunner({ [INSPECT]: failed('boom', 3) });
    await expect(
      checkConsumerManifest(fake.runner, () => undefined, ID, ['pluginKey']),
    ).rejects.toThrow(`after install: ${INSPECT} exited 3.`);
  });
});
