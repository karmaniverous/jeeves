/**
 * Human-readable lines for resolved plugin config and consumer config (dry
 * run and live), with secret values redacted, plus the warnings, notices and
 * restart notice printed at the end of `jeeves install`/`jeeves update`.
 * Pure.
 *
 * @module
 */

import type { ConsumerConfigResolution } from './consumers/consumerResolve.js';
import type {
  PluginConfigResolution,
  ResolvedConfigValue,
} from './pluginConfigResolve.js';
import { SECRET_PLACEHOLDER } from './secrets.js';

const valueLine = (v: ResolvedConfigValue): string => {
  const shown = v.secret ? SECRET_PLACEHOLDER : JSON.stringify(v.value);
  return `  ${v.pluginId}.${v.key} = ${shown} (${v.source}; ${v.write ? 'write' : 'keep'})`;
};

/**
 * Describe resolved plugin config and consumer config.
 *
 * @param resolution - Resolved plugin config.
 * @param consumers - Resolved consumer config.
 * @returns Lines such as
 *   `jeeves-server-openclaw.pluginKey = <redacted> (generated; write)`.
 */
export function describePluginConfig(
  resolution?: PluginConfigResolution,
  consumers?: ConsumerConfigResolution,
): string[] {
  const lines = [
    ...(resolution?.values ?? []),
    ...(consumers?.values ?? []),
  ].map(valueLine);
  for (const write of consumers?.writes ?? []) {
    for (const set of write.set) {
      lines.push(`  ${set} (${write.path}; values not shown; write)`);
    }
  }
  for (const warning of consumers?.warnings ?? []) {
    lines.push(`  warning: ${warning}`);
  }
  for (const notice of consumers?.notices ?? []) {
    lines.push(`  notice: ${notice}`);
  }
  for (const id of resolution?.unknownPluginIds ?? []) {
    lines.push(`  ${id}: no known config schema; config left unchanged`);
  }
  return lines.length > 0 ? ['Plugin config:', ...lines] : [];
}

/**
 * Notices for the end of an install/update: every consumer warning and
 * notice again, and after a live run that wrote a parent config, a notice
 * to restart that parent.
 *
 * @param consumers - Resolved consumer config.
 * @param dryRun - Whether nothing was changed.
 * @returns Notice lines (never containing a secret).
 */
export function pluginConfigNotices(
  consumers: ConsumerConfigResolution | undefined,
  dryRun: boolean,
): string[] {
  const notices = [
    ...(consumers?.warnings ?? []).map((w) => `Warning: ${w}`),
    ...(consumers?.notices ?? []).map((n) => `Notice: ${n}`),
  ];
  if (!dryRun) {
    for (const write of consumers?.writes ?? []) {
      notices.push(
        `Updated ${write.changes.map((c) => `consumers.${c.consumerId}`).join(', ')} in ${write.path} (values not shown). Restart jeeves-${write.parent} to apply it.`,
      );
    }
  }
  return notices;
}
