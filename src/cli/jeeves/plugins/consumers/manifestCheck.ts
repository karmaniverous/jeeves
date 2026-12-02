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
 * missing) fails the command before any plugin config is written; the
 * parent slice already written stays (a re-run is idempotent).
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

/** `properties` keys of a config schema; undefined when it has none. */
function declaredFields(schema: unknown): string[] | undefined {
  if (!isRecord(schema)) return undefined;
  const properties = schema['properties'];
  return isRecord(properties) ? Object.keys(properties) : undefined;
}

/** The manifest's config schema from a plugin record, or its file. */
function manifestSchema(
  plugin: Record<string, unknown>,
  readText: ReadTextFile,
): unknown {
  if (isRecord(plugin['configJsonSchema'])) return plugin['configJsonSchema'];
  const rootDir = plugin['rootDir'];
  if (typeof rootDir !== 'string') return undefined;
  const text = readText(join(rootDir, MANIFEST_FILE));
  if (text === undefined) return undefined;
  try {
    const manifest: unknown = JSON.parse(text);
    return isRecord(manifest) ? manifest['configSchema'] : undefined;
  } catch {
    return undefined;
  }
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
  const declared = plugin
    ? declaredFields(manifestSchema(plugin, readText))
    : undefined;
  const after =
    'No plugin config was written; the parent slice stays. Re-run once fixed.';
  if (declared === undefined) {
    throw new ConsumerConfigError(
      `Can't read ${pluginId}'s ${MANIFEST_FILE} configSchema after install${installed.ok ? '' : ` (${installed.reason})`}. ${after}`,
    );
  }
  const missing = fields.filter((f) => !declared.includes(f));
  if (missing.length > 0) {
    throw new ConsumerConfigError(
      `${pluginId}'s ${MANIFEST_FILE} configSchema does not declare ${missing.join(', ')}, which its jeeves.consumerConfig secrets are written to. ${after}`,
    );
  }
}
