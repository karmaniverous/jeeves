/**
 * Resolve consumer config for every plugin being installed or updated: read
 * each parent config a declaring plugin needs (read-only), plan its slice
 * and secrets, and group the slice writes by file. Pure apart from the
 * injected file reader and seed generator.
 *
 * @remarks
 * - A plugin with no declaration reads nothing. A `jeeves-server-openclaw`
 *   version with none (before 3.17, spec 5.8 Q16) gets a warning that this
 *   CLI does not manage its key, and nothing is written for it.
 * - `--plugin-config` values for a consumer sit under its own section,
 *   keyed by its plugin id, by plugin-config field (Q15); a field the
 *   declaration doesn't name as a secret fails, and so does a secret mapped
 *   to a field jeeves itself writes (`configRoot`, `apiUrl`).
 * - The parent config is under the plugin's resolved `configRoot` (the one
 *   it reads), else the passed or inherited config root.
 *
 * @module
 */

import { isRecord } from '../../../../utils.js';
import type { PluginsConfig } from '../configPatch.js';
import type { ConfigSetOperation } from '../openclawCommands.js';
import type {
  PluginConfigRequest,
  PluginConfigResolution,
  ResolvedConfigValue,
} from '../pluginConfigResolve.js';
import {
  componentOf,
  consumerSection,
  PLUGIN_CONFIG_FIELDS,
} from '../pluginConfigSchema.js';
import {
  type CompiledDeclaration,
  SECRETS_KEY,
} from './consumerDeclaration.js';
import { ConsumerConfigError } from './consumerError.js';
import { type ConsumerPlan, planConsumer } from './consumerSlice.js';
import { parentConfigPath, parseParentSlice } from './parentConfig.js';
import type { SliceFileWrite } from './sliceWrite.js';

/** A plugin being installed, with its declaration (if any). */
export interface ConsumerCandidate {
  /** OpenClaw plugin id. */
  pluginId: string;
  /** npm package. */
  packageName: string;
  /** Exact version. */
  version: string;
  /** Its declaration, when the version makes one. */
  consumerConfig?: CompiledDeclaration;
}

/** A post-install manifest check. */
export interface ManifestCheck {
  /** Plugin id. */
  pluginId: string;
  /** Plugin-config fields its manifest must declare. */
  fields: string[];
}

/** Consumer config for an install/update. */
export interface ConsumerConfigResolution {
  /** Parent config writes, one per file. */
  writes: SliceFileWrite[];
  /** Plugin-config secret writes (after install and the manifest check). */
  ops: ConfigSetOperation[];
  /** Secret values, to redact from output. */
  secrets: string[];
  /** Plugin-config secret values, for display. */
  values: ResolvedConfigValue[];
  /** Manifest checks to run after install. */
  checks: ManifestCheck[];
  /** Warnings (no secrets). */
  warnings: string[];
  /** Notices (no secrets). */
  notices: string[];
}

/** Plugin id whose key an earlier CLI managed (Q16), with its field. */
const LEGACY_KEYED: ReadonlyMap<string, string> = new Map([
  ['jeeves-server-openclaw', 'pluginKey'],
]);

/** The plugin entry's current config. */
function pluginConfigOf(plugins: PluginsConfig, pluginId: string) {
  const entry = plugins.entries?.[pluginId];
  const config = isRecord(entry) ? entry['config'] : undefined;
  return isRecord(config) ? config : {};
}

/** Config root the parent config is under. */
function configRootOf(
  pluginId: string,
  base: PluginConfigResolution | undefined,
  request: PluginConfigRequest,
): string {
  const row = base?.values.find(
    (v) => v.pluginId === pluginId && v.key === 'configRoot',
  );
  const root =
    typeof row?.value === 'string'
      ? row.value
      : (request.options.configRoot ??
        request.file.configRoot ??
        request.inheritedConfigRoot);
  if (root === undefined) {
    throw new ConsumerConfigError(
      `No config root for ${pluginId}'s parent config: pass --config-root <path>.`,
    );
  }
  return root;
}

/** Check the declaration's secret fields against the passed values. */
function checkFields(
  candidate: ConsumerCandidate,
  compiled: CompiledDeclaration,
  explicit: Record<string, string>,
): void {
  const label = `${candidate.packageName}@${candidate.version}`;
  const fields = Object.values(compiled.declaration.secrets ?? {});
  const component = componentOf(candidate.pluginId);
  const builtIn = component
    ? PLUGIN_CONFIG_FIELDS[component].map((f) => f.key)
    : [];
  for (const field of fields) {
    if (builtIn.includes(field)) {
      throw new ConsumerConfigError(
        `${label}: jeeves.consumerConfig.secrets maps to ${candidate.pluginId}.${field}, which jeeves writes itself.`,
      );
    }
  }
  for (const key of Object.keys(explicit)) {
    if (!fields.includes(key)) {
      throw new ConsumerConfigError(
        `--plugin-config ${candidate.pluginId}.${key}: ${label} declares no such secret field${fields.length > 0 ? ` (declared: ${fields.join(', ')})` : ''}.`,
      );
    }
  }
}

/** Merge one consumer plan into the resolution. */
function addPlan(
  out: ConsumerConfigResolution,
  pluginId: string,
  plan: ConsumerPlan,
): void {
  if (plan.change) {
    let write = out.writes.find((w) => w.path === plan.path);
    if (!write) {
      write = { path: plan.path, parent: plan.parent, changes: [], set: [] };
      out.writes.push(write);
    }
    write.changes.push(plan.change);
    write.set.push(
      `consumers.${pluginId}: ${plan.set.length > 0 ? plan.set.join(', ') : SECRETS_KEY}`,
    );
  }
  out.ops.push(...plan.ops);
  out.secrets.push(...plan.secrets);
  out.values.push(...plan.values);
  if (plan.manifestFields.length > 0) {
    out.checks.push({ pluginId, fields: plan.manifestFields });
  }
  out.warnings.push(...plan.warnings);
  out.notices.push(...plan.notices);
}

/**
 * Resolve consumer config for the plugins being installed.
 *
 * @param candidates - Plugins being installed, with their declarations.
 * @param plugins - Current `plugins` config slice.
 * @param base - Resolved built-in plugin config (each plugin's configRoot).
 * @param request - Passed values, inherited config root and ports.
 * @returns The resolution.
 * @throws ConsumerConfigError before any change when a consumer can't be
 *   written safely.
 */
export function resolveConsumerConfig(
  candidates: readonly ConsumerCandidate[],
  plugins: PluginsConfig,
  base: PluginConfigResolution | undefined,
  request: PluginConfigRequest,
): ConsumerConfigResolution {
  const out: ConsumerConfigResolution = {
    writes: [],
    ops: [],
    secrets: [],
    values: [],
    checks: [],
    warnings: [],
    notices: [],
  };
  for (const candidate of candidates) {
    const { pluginId, consumerConfig } = candidate;
    const label = `${candidate.packageName}@${candidate.version}`;
    const explicit = consumerSection(request.file, pluginId);
    if (!consumerConfig) {
      const legacy = LEGACY_KEYED.get(pluginId);
      if (legacy !== undefined) {
        out.warnings.push(
          `${label} declares no jeeves.consumerConfig (a version before 3.17), so this CLI does not manage its ${legacy}; nothing was written to the jeeves-server config for it. Upgrade the plugin, or keep this host on the 0.12 jeeves CLI.`,
        );
      }
      if (Object.keys(explicit).length > 0) {
        out.warnings.push(
          `--plugin-config ${pluginId} was ignored: ${label} declares no jeeves.consumerConfig.`,
        );
      }
      continue;
    }
    checkFields(candidate, consumerConfig, explicit);
    const configRoot = configRootOf(pluginId, base, request);
    const text = request.readTextFile(
      parentConfigPath(configRoot, consumerConfig.declaration.parent),
    );
    const plan = planConsumer(
      {
        pluginId,
        label,
        compiled: consumerConfig,
        configRoot,
        pluginConfig: pluginConfigOf(plugins, pluginId),
        explicit,
      },
      parseParentSlice(text, pluginId),
      request.generateSecret,
    );
    addPlan(out, pluginId, plan);
  }
  return out;
}
