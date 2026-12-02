/**
 * Plugin operation plans: pure step builders (descriptions live in
 * `describeStep.ts`, execution in `executePlan.ts`).
 *
 * @remarks
 * A plan is computed from read-only state (config slice, resolved versions,
 * install records, declared hooks, legacy directories) and then either
 * printed (`--dry-run`) or executed by {@link executePlan}. Step order encodes
 * the safety rules: consumer slices are written to their parents' config
 * first; legacy copies are removed only after the npm install succeeded;
 * plugin config and hook grants are written in one batch before the installs
 * (a running gateway activates each plugin at once, and every config write
 * costs one gateway hot reload); consumer secrets reach plugin config only
 * after the installs and the manifest check; config repair runs only after
 * uninstall succeeded. Config writes
 * are `configSetBatch` steps, run as `openclaw config set --batch-file` with an
 * owner-only temp file, so no value (secret or not) is on a command line.
 *
 * @module
 */

import { computeHookAccessOps, type PluginsConfig } from './configPatch.js';
import type { CompiledDeclaration } from './consumers/consumerDeclaration.js';
import type { ConsumerConfigResolution } from './consumers/consumerResolve.js';
import type { SliceFileWrite } from './consumers/sliceWrite.js';
import {
  type ConfigSetOperation,
  OPENCLAW_BIN,
  pluginUninstallArgs,
} from './openclawCommands.js';
import type { PluginConfigResolution } from './pluginConfigResolve.js';
import type { PluginTarget } from './pluginSpec.js';

/** A plan step. */
export type PlanStep =
  | {
      kind: 'exec';
      command: string;
      args: string[];
    }
  | {
      /** `openclaw plugins install` with gateway settle and recovery. */
      kind: 'pluginInstall';
      pluginId: string;
      packageName: string;
      version: string;
    }
  | {
      kind: 'configSetBatch';
      ops: ConfigSetOperation[];
      /** Secret values to redact from logs and errors. */
      redact?: string[];
    }
  | {
      /** Let OpenClaw clear pending plugin migrations (best effort). */
      kind: 'migrationSweep';
    }
  | { kind: 'removeDir'; path: string }
  | {
      /** Write consumer slices into one parent config file. */
      kind: 'consumerSliceWrite';
      write: SliceFileWrite;
    }
  | {
      /** Check the installed manifest declares the secret fields. */
      kind: 'consumerManifestCheck';
      pluginId: string;
      fields: string[];
    }
  | {
      kind: 'repairAfterUninstall';
      before: PluginsConfig;
      pluginIds: string[];
    };

/** A target with its exact version and what the plan must do for it. */
export interface ResolvedTarget extends PluginTarget {
  /** Exact version to install. */
  version: string;
  /** Legacy `extensions/<id>` copy to remove after install. */
  legacyDir?: string;
  /** Already installed from npm at `version`: skip `plugins install`. */
  installed?: boolean;
  /** Conversation hooks the package declares (non-empty: grant access). */
  conversationHooks: string[];
  /** Its `jeeves.consumerConfig` declaration, when it makes one. */
  consumerConfig?: CompiledDeclaration;
}

/** An installed plugin to uninstall. */
export interface UninstallTarget {
  /** OpenClaw plugin id. */
  pluginId: string;
  /** Legacy `extensions/<id>` copy to remove. */
  legacyDir?: string;
}

const openclaw = (args: string[]): PlanStep => ({
  kind: 'exec',
  command: OPENCLAW_BIN,
  args,
});

/** A config batch step (secrets attached for redaction when present). */
const configBatch = (
  ops: ConfigSetOperation[],
  secrets: readonly string[],
): PlanStep => ({
  kind: 'configSetBatch',
  ops,
  ...(secrets.length > 0 ? { redact: [...secrets] } : {}),
});

/**
 * Build the install/update plan.
 *
 * @param targets - Resolved targets.
 * @param plugins - Current `plugins` config slice.
 * @param config - Resolved plugin config to write (optional).
 * @param consumers - Resolved consumer config to write (optional).
 * @returns The consumer slice writes (first, so a failure there, e.g. a held
 *   lock, leaves OpenClaw untouched); then one config batch (preceded by a
 *   sweep when nothing is installed) with every resolved
 *   `plugins.entries.<id>.config` value and hook access for targets that
 *   declare conversation hooks; then, per target not yet installed at its
 *   version, the `openclaw plugins install` and a migration sweep; then the
 *   consumer manifest checks and one batch with the consumer secrets; then
 *   legacy removals.
 *
 *   Plugin config and hook access are written before the installs: a
 *   running gateway activates each plugin as soon as it is installed and
 *   plugins read their config (e.g. `configRoot`) and hook policy at
 *   registration, so both must already be there (the config also overrides
 *   manifest defaults, e.g. the watcher's `configRoot`). Hook access is the
 *   documented per-plugin opt-in
 *   `plugins.entries.<id>.hooks.allowConversationAccess` (OpenClaw
 *   `docs/gateway/config-extensions.md`, `docs/plugins/hooks.md`): without
 *   it OpenClaw blocks a non-bundled plugin's conversation hooks such as
 *   `before_prompt_build`. One batch for all plugins means one gateway hot
 *   reload for the config plus one per install, instead of two per plugin
 *   (each reload stalls the gateway: https://github.com/openclaw/openclaw/issues/159698).
 *   Consumer secrets wait for the manifest check (spec 5.8, Q10): the
 *   manifest is inside the package. Re-running after a later failure
 *   converges: the parent then has the value and the plugin side copies it.
 */
export function buildInstallPlan(
  targets: readonly ResolvedTarget[],
  plugins: PluginsConfig,
  config?: PluginConfigResolution,
  consumers?: ConsumerConfigResolution,
): PlanStep[] {
  const steps: PlanStep[] = (consumers?.writes ?? []).map((write) => ({
    kind: 'consumerSliceWrite',
    write,
  }));
  const toInstall = targets.filter((t) => t.installed !== true);
  const ops = [
    ...(config?.ops ?? []),
    ...computeHookAccessOps(
      plugins,
      targets
        .filter((t) => t.conversationHooks.length > 0)
        .map((t) => t.pluginId),
    ),
  ];
  const secretOps = consumers?.ops ?? [];
  if (toInstall.length === 0 && ops.length + secretOps.length > 0) {
    steps.push({ kind: 'migrationSweep' });
  }
  if (ops.length > 0) steps.push(configBatch(ops, []));
  for (const t of toInstall) {
    steps.push({
      kind: 'pluginInstall',
      pluginId: t.pluginId,
      packageName: t.packageName,
      version: t.version,
    });
    steps.push({ kind: 'migrationSweep' });
  }
  for (const check of consumers?.checks ?? []) {
    steps.push({ kind: 'consumerManifestCheck', ...check });
  }
  if (consumers && secretOps.length > 0) {
    steps.push(configBatch(secretOps, consumers.secrets));
  }
  for (const t of targets) {
    if (t.legacyDir) steps.push({ kind: 'removeDir', path: t.legacyDir });
  }
  return steps;
}

/**
 * Build the uninstall plan.
 *
 * @param targets - Installed plugins to remove.
 * @param before - `plugins` config slice captured before uninstall.
 * @returns Uninstall steps, legacy removals, then the S1 config repair.
 */
export function buildUninstallPlan(
  targets: readonly UninstallTarget[],
  before: PluginsConfig,
): PlanStep[] {
  if (targets.length === 0) return [];
  const steps: PlanStep[] = targets.map((t) =>
    openclaw(pluginUninstallArgs(t.pluginId)),
  );
  for (const t of targets) {
    if (t.legacyDir) steps.push({ kind: 'removeDir', path: t.legacyDir });
  }
  steps.push({
    kind: 'repairAfterUninstall',
    before,
    pluginIds: targets.map((t) => t.pluginId),
  });
  return steps;
}
