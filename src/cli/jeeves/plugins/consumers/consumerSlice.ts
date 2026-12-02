/**
 * Plan one consumer's slice of its parent's config and its plugin-config
 * secrets, for `jeeves install` and `jeeves update`. Pure.
 *
 * @remarks
 * From the parent's current slice (spec 5.8): fill `defaults` where missing
 * (a value someone set is never overwritten), decide each secret (see
 * `consumerSecrets.ts`), record `$secrets` (the declared secret fields plus
 * any already listed, so nothing listed stops being redacted), then validate
 * the slice without `$secrets` against the declared schema. An invalid slice
 * fails before anything is written, naming each field. Fields the
 * declaration's `properties` no longer list are left in place with a notice
 * and are not validated (so `additionalProperties: false` doesn't turn a
 * dropped field into a failed update). The slice is
 * written only when it changes, so a re-run writes nothing.
 *
 * @module
 */

import { configValuePath } from '../configPatch.js';
import type { ConfigSetOperation } from '../openclawCommands.js';
import type { ResolvedConfigValue } from '../pluginConfigResolve.js';
import {
  type CompiledDeclaration,
  SECRETS_KEY,
} from './consumerDeclaration.js';
import { ConsumerConfigError } from './consumerError.js';
import { decideConsumerSecret } from './consumerSecrets.js';
import { parentConfigPath, type ParentSlice } from './parentConfig.js';
import { listedProperties } from './sliceSchema.js';
import type { SliceChange } from './sliceWrite.js';

/** One consumer being installed, with what its plan needs. */
export interface ConsumerTarget {
  /** Consumer plugin id. */
  pluginId: string;
  /** `<package>@<version>`, for messages. */
  label: string;
  /** Its compiled declaration. */
  compiled: CompiledDeclaration;
  /** Platform config root the parent config is under. */
  configRoot: string;
  /** The plugin entry's current `config`. */
  pluginConfig: Record<string, unknown>;
  /** Values passed for it in `--plugin-config`, by plugin-config field. */
  explicit: Record<string, string>;
}

/** The plan for one consumer. */
export interface ConsumerPlan {
  /** Parent config file. */
  path: string;
  /** Parent component name. */
  parent: string;
  /** Slice change (undefined: nothing to write). */
  change?: SliceChange;
  /** What the change sets, for display (no values). */
  set: string[];
  /** Plugin-config secret writes. */
  ops: ConfigSetOperation[];
  /** Secret values, to redact from output. */
  secrets: string[];
  /** Plugin-config secret values, for display. */
  values: ResolvedConfigValue[];
  /** Plugin-config fields the plugin's manifest must declare. */
  manifestFields: string[];
  /** Warnings (no secrets). */
  warnings: string[];
  /** Notices (no secrets). */
  notices: string[];
}

/** The slice as validated: without `$secrets` and the dropped fields. */
const validated = (
  slice: Record<string, unknown>,
  dropped: readonly string[],
): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(slice).filter(
      ([k]) => k !== SECRETS_KEY && !dropped.includes(k),
    ),
  );

/** Existing fields the declaration's schema no longer lists. */
const droppedFields = (
  existing: Record<string, unknown> | undefined,
  declared: Record<string, unknown> | undefined,
): string[] =>
  declared === undefined
    ? []
    : Object.keys(existing ?? {}).filter(
        (key) => key !== SECRETS_KEY && !Object.hasOwn(declared, key),
      );

/** `$secrets` after this install: declared fields plus those already listed. */
function secretsList(
  existing: Record<string, unknown> | undefined,
  declared: readonly string[],
): string[] {
  const listed = existing?.[SECRETS_KEY];
  const kept = Array.isArray(listed)
    ? listed.filter((f): f is string => typeof f === 'string')
    : [];
  return [...new Set([...kept, ...declared])].sort();
}

/**
 * Plan one consumer.
 *
 * @param target - The consumer and its inputs.
 * @param parent - Its parent config's slice state.
 * @param generate - Generates a new seed.
 * @returns The plan.
 * @throws ConsumerConfigError when a secret can't be synced or the slice is
 *   invalid (nothing is written).
 */
export function planConsumer(
  target: ConsumerTarget,
  parent: ParentSlice,
  generate: () => string,
): ConsumerPlan {
  const { pluginId, label, compiled } = target;
  const { declaration } = compiled;
  const path = parentConfigPath(target.configRoot, declaration.parent);
  const plan: ConsumerPlan = {
    path,
    parent: declaration.parent,
    set: [],
    ops: [],
    secrets: [],
    values: [],
    manifestFields: Object.values(declaration.secrets ?? {}),
    warnings: [],
    notices: [],
  };
  const existing = parent.kind === 'ok' ? parent.slice : undefined;
  const next: Record<string, unknown> = { ...existing };
  if (parent.kind === 'ok') {
    for (const [key, value] of Object.entries(declaration.defaults ?? {})) {
      if (next[key] !== undefined) continue;
      next[key] = structuredClone(value);
      plan.set.push(`${key} (default)`);
    }
  }
  for (const [field, pluginField] of Object.entries(
    declaration.secrets ?? {},
  )) {
    const current = target.pluginConfig[pluginField];
    const decision = decideConsumerSecret({
      consumerId: pluginId,
      field,
      pluginField,
      parentName: declaration.parent,
      path,
      parent,
      ...(pluginField in target.explicit
        ? { explicit: target.explicit[pluginField] }
        : {}),
      ...(typeof current === 'string' && current !== ''
        ? { plugin: current }
        : {}),
      generate,
    });
    if (decision.sliceValue !== undefined) {
      next[field] = decision.sliceValue;
      plan.set.push(`${field} (secret)`);
    }
    if (decision.warning) plan.warnings.push(decision.warning);
    plan.secrets.push(decision.value);
    plan.values.push({
      pluginId,
      key: pluginField,
      value: decision.value,
      source: decision.source,
      secret: true,
      write: decision.writePlugin,
    });
    if (decision.writePlugin) {
      plan.ops.push({
        path: configValuePath(pluginId, pluginField),
        value: decision.value,
      });
    }
  }
  if (parent.kind !== 'ok') {
    if (declaration.secrets === undefined) {
      plan.warnings.push(
        parent.kind === 'noFile'
          ? `${path} not found; consumers.${pluginId} was not written.`
          : `${path} ${parent.reason}; consumers.${pluginId} was not checked or written.`,
      );
    }
    return plan;
  }
  const secrets = secretsList(existing, Object.keys(declaration.secrets ?? {}));
  if (secrets.length > 0) next[SECRETS_KEY] = secrets;
  const dropped = droppedFields(existing, listedProperties(declaration.schema));
  const result = compiled.sliceSchema.safeParse(validated(next, dropped));
  if (!result.success) {
    const issues = result.error.issues.map(
      (i) =>
        `  - ${['consumers', pluginId, ...i.path].join('.')}: ${i.message}`,
    );
    throw new ConsumerConfigError(
      [
        `consumers.${pluginId} in ${path} does not match the schema ${label} declares; nothing was written:`,
        ...issues,
      ].join('\n'),
    );
  }
  for (const key of dropped) {
    plan.notices.push(
      `consumers.${pluginId}.${key} in ${path} is not declared by ${label}; left in place.`,
    );
  }
  if (JSON.stringify(next) !== JSON.stringify(existing ?? {})) {
    plan.change = {
      consumerId: pluginId,
      ...(existing ? { expected: existing } : {}),
      next,
    };
  }
  return plan;
}
