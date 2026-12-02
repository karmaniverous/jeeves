/**
 * Check, after `openclaw plugins install`, that a consumer plugin's manifest
 * (`openclaw.plugin.json` `configSchema`) declares each plugin-config field
 * its secrets are written to (spec 5.8, Q10). Read-only.
 *
 * @remarks
 * The manifest is inside the package, so this runs only once OpenClaw has
 * installed it (under `--dry-run` it is skipped with a notice). The
 * installed plugin is read with `openclaw plugins inspect --all --json`
 * (loads no plugin code): the plugin record's `configJsonSchema` (the
 * manifest's `configSchema`) when reported, else `openclaw.plugin.json` in
 * its `rootDir`. A field is declared when it is a key of the schema's
 * `properties`. Anything else (plugin not reported, no schema, a field
 * missing) fails the command, saying which, before any plugin config is
 * written; the parent slice already written stays (a re-run is idempotent).
 * Both field names are OpenClaw's `PluginRecord` (`src/plugins/registry-types.ts`):
 * `configJsonSchema` is filled from the manifest only when the plugin is
 * loaded, so the `rootDir` file is the usual source.
 *
 * @module
 */

import { join } from 'node:path';

import { isRecord } from '../../../../utils.js';
import type { CommandRunner } from '../commandRunner.js';
import { readInstalledPlugins } from '../installedPlugins.js';
import { ConsumerConfigError } from './consumerError.js';
import type { ReadTextFile } from './parentConfig.js';

/** Manifest file name inside a plugin's root directory. */
const MANIFEST_FILE = 'openclaw.plugin.json';

/** The declared fields, or why they can't be read. */
type Declared = { fields: string[] } | { problem: string };

/** `properties` keys of a config schema. */
function declaredFields(schema: unknown): Declared {
  const properties = isRecord(schema) ? schema['properties'] : undefined;
  return isRecord(properties)
    ? { fields: Object.keys(properties) }
    : { problem: 'its configSchema has no properties' };
}

/** The declared fields from a plugin record, or its manifest file. */
function manifestFields(
  plugin: Record<string, unknown>,
  readText: ReadTextFile,
): Declared {
  if (isRecord(plugin['configJsonSchema'])) {
    return declaredFields(plugin['configJsonSchema']);
  }
  const rootDir = plugin['rootDir'];
  if (typeof rootDir !== 'string') {
    return {
      problem: 'its inspect record has neither configJsonSchema nor rootDir',
    };
  }
  const path = join(rootDir, MANIFEST_FILE);
  const text = readText(path);
  if (text === undefined) return { problem: `${path} can't be read` };
  let manifest: unknown;
  try {
    manifest = JSON.parse(text);
  } catch {
    manifest = undefined;
  }
  return isRecord(manifest)
    ? declaredFields(manifest['configSchema'])
    : { problem: `${path} is not a JSON object` };
}

/**
 * Check that an installed plugin's manifest declares the given fields.
 *
 * @param runner - Command runner.
 * @param readText - File reader (the manifest file).
 * @param pluginId - Plugin id.
 * @param fields - Plugin-config fields to find.
 * @throws ConsumerConfigError when the manifest can't be read or a field is
 *   not declared.
 */
export async function checkConsumerManifest(
  runner: CommandRunner,
  readText: ReadTextFile,
  pluginId: string,
  fields: readonly string[],
): Promise<void> {
  const installed = await readInstalledPlugins(runner);
  const plugin = installed.ok
    ? installed.byId.get(pluginId)?.plugin
    : undefined;
  const declared: Declared = !installed.ok
    ? { problem: installed.reason }
    : plugin
      ? manifestFields(plugin, readText)
      : { problem: `OpenClaw does not report ${pluginId} as installed` };
  const after =
    'No plugin config was written; the parent slice stays. Re-run once fixed.';
  if ('problem' in declared) {
    throw new ConsumerConfigError(
      `Can't check ${pluginId}'s ${MANIFEST_FILE} configSchema after install: ${declared.problem}. ${after}`,
    );
  }
  const missing = fields.filter((f) => !declared.fields.includes(f));
  if (missing.length > 0) {
    throw new ConsumerConfigError(
      `${pluginId}'s ${MANIFEST_FILE} configSchema does not declare ${missing.join(', ')}, which its jeeves.consumerConfig secrets are written to. ${after}`,
    );
  }
}
