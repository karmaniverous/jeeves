/**
 * Decide one consumer secret for both ends: the slice field in the parent's
 * config and the plugin-config field (`plugins.entries.<consumerId>.config.<field>`).
 * Pure.
 *
 * @remarks
 * The rules jeeves-server's plugin key followed before 0.13 (owner,
 * 2026-09-25), made generic (spec 5.8):
 * - a value passed in `--plugin-config` (under the consumer's own section)
 *   is written to both ends;
 * - else a literal slice value wins: the plugin gets it, and a different
 *   plugin value fails before any change (pass a value to resolve it);
 * - else the plugin's value is copied into the slice;
 * - else one is generated and written to both ends.
 * A `${VAR}` reference (or any non-string) in the slice is never
 * overwritten: the plugin side is written or kept with a warning, and it
 * fails when a value would have to be generated (it could not be synced).
 * Without a parent config file the slice is never created: the same, with a
 * warning. A parent config that can't be read fails unless the plugin
 * already has a value and none is passed (then nothing changes, with a
 * warning). Messages never contain a secret.
 *
 * @module
 */

import { ConsumerConfigError } from './consumerError.js';
import type { ParentSlice } from './parentConfig.js';

/** Where the decided value came from. */
export type SecretSource = 'file' | 'existing' | 'parent config' | 'generated';

/** The decision for one secret. */
export interface SecretDecision {
  /** Value of the plugin-config field. */
  value: string;
  /** Provenance. */
  source: SecretSource;
  /** Write the plugin-config field. */
  writePlugin: boolean;
  /** Value to set in the slice (undefined: leave the slice field). */
  sliceValue?: string;
  /** Warning to print (no secret). */
  warning?: string;
}

/** Inputs of {@link decideConsumerSecret}. */
export interface SecretInput {
  /** Consumer plugin id. */
  consumerId: string;
  /** Slice field. */
  field: string;
  /** Plugin-config field. */
  pluginField: string;
  /** Parent component name (for messages). */
  parentName: string;
  /** Parent config file (for messages). */
  path: string;
  /** The parent config's slice state. */
  parent: ParentSlice;
  /** Value passed in `--plugin-config`. */
  explicit?: string;
  /** The plugin-config field's current value (non-empty string). */
  plugin?: string;
  /** Generate a new seed. */
  generate: () => string;
}

type SliceValue =
  { kind: 'absent' } | { kind: 'literal'; value: string } | { kind: 'opaque' };

/** Classify the slice field's current value. */
function sliceValueOf(parent: ParentSlice, field: string): SliceValue {
  const value = parent.kind === 'ok' ? parent.slice?.[field] : undefined;
  if (value === undefined || value === '') return { kind: 'absent' };
  if (typeof value === 'string' && !value.includes('${')) {
    return { kind: 'literal', value };
  }
  return { kind: 'opaque' };
}

/**
 * Decide one secret.
 *
 * @param input - Current state and the passed value.
 * @returns The decision.
 * @throws ConsumerConfigError on a mismatch or an unsafe state.
 */
export function decideConsumerSecret(input: SecretInput): SecretDecision {
  const { consumerId, field, pluginField, path, parent, explicit, plugin } =
    input;
  const slicePath = `consumers.${consumerId}.${field}`;
  const at = `${slicePath} in ${path}`;
  const hint = `Pass { "${consumerId}": { "${pluginField}": "<seed>" } } in --plugin-config to write one seed to both ends.`;
  if (
    parent.kind === 'unreadable' &&
    (explicit !== undefined || plugin === undefined)
  ) {
    throw new ConsumerConfigError(
      `${path} ${parent.reason}, so ${at} can't be read or set. Fix the file and re-run.`,
    );
  }
  const slice = sliceValueOf(parent, field);
  const warning =
    parent.kind === 'noFile'
      ? `${path} not found; only ${consumerId}.${pluginField} was set. Set ${slicePath} there to the same seed, then restart jeeves-${input.parentName}.`
      : parent.kind === 'unreadable'
        ? `${path} ${parent.reason}; ${at} was not checked.`
        : slice.kind === 'opaque'
          ? `${at} is not a literal seed (e.g. an env reference) and was left unchanged; make sure it resolves to ${consumerId}.${pluginField}.`
          : undefined;
  const decide = (value: string, source: SecretSource): SecretDecision => {
    const writable =
      parent.kind === 'ok' &&
      slice.kind !== 'opaque' &&
      !(slice.kind === 'literal' && slice.value === value);
    return {
      value,
      source,
      writePlugin: value !== plugin,
      ...(writable ? { sliceValue: value } : {}),
      ...(warning ? { warning } : {}),
    };
  };
  if (explicit !== undefined) return decide(explicit, 'file');
  if (slice.kind === 'literal') {
    if (plugin !== undefined && plugin !== slice.value) {
      throw new ConsumerConfigError(
        `${consumerId}.${pluginField} in openclaw.json differs from ${at}; the parent would reject the plugin. Nothing was changed. ${hint}`,
      );
    }
    return decide(
      slice.value,
      plugin === undefined ? 'parent config' : 'existing',
    );
  }
  if (plugin !== undefined) return decide(plugin, 'existing');
  if (parent.kind === 'ok' && slice.kind === 'absent') {
    return decide(input.generate(), 'generated');
  }
  throw new ConsumerConfigError(
    parent.kind === 'noFile'
      ? `${path} not found, so a generated ${consumerId}.${pluginField} could not be given to the parent. Nothing was changed. Create the parent config first, or pass a value and set ${at} to the same seed yourself.`
      : `${at} is not a literal seed (e.g. an env reference), so ${consumerId}.${pluginField} can't be derived from it. Nothing was changed. ${hint}`,
  );
}
