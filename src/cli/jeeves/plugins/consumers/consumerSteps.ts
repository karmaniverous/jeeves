/**
 * Describe and execute the consumer plan steps: a parent config slice
 * write (lock, re-check, backup, atomic write) and the post-install
 * manifest check. Secrets never appear in a line.
 *
 * @module
 */

import type { CommandRunner } from '../commandRunner.js';
import type { PlanStep } from '../plan.js';
import { checkConsumerManifest } from './manifestCheck.js';
import type { ReadTextFile } from './parentConfig.js';
import type { ConsumerSliceWriter } from './sliceWrite.js';

/** A consumer plan step. */
export type ConsumerStep = Extract<
  PlanStep,
  { kind: 'consumerSliceWrite' | 'consumerManifestCheck' }
>;

/** Ports the consumer steps use. */
export interface ConsumerStepPorts {
  /** Command runner (manifest check). */
  runner: CommandRunner;
  /** Writes consumer slices (backup, lock, atomic write). */
  consumerSlices: ConsumerSliceWriter;
  /** Reads a file (the installed manifest). */
  readTextFile: ReadTextFile;
  /** Line logger. */
  log: (line: string) => void;
}

/**
 * Human-readable lines for a consumer step (dry run and live log).
 *
 * @param step - The step.
 * @returns Lines (no secret values).
 */
export function describeConsumerStep(step: ConsumerStep): string[] {
  if (step.kind === 'consumerManifestCheck') {
    return [
      `check ${step.pluginId}'s openclaw.plugin.json configSchema declares ${step.fields.join(', ')} (after install; skipped under --dry-run)`,
    ];
  }
  const { path, set } = step.write;
  return [
    `set in ${path} (values not shown; backup ${path}.bak-<timestamp> first, then atomic write):`,
    ...set.map((line) => `  ${line}`),
  ];
}

/**
 * Execute a consumer step.
 *
 * @param step - The step.
 * @param ports - Ports.
 * @throws ConsumerConfigError when the manifest check fails; Error when a
 *   slice changed since the plan.
 */
export async function executeConsumerStep(
  step: ConsumerStep,
  ports: ConsumerStepPorts,
): Promise<void> {
  if (step.kind === 'consumerManifestCheck') {
    await checkConsumerManifest(
      ports.runner,
      ports.readTextFile,
      step.pluginId,
      step.fields,
    );
    ports.log(
      `${step.pluginId}: openclaw.plugin.json declares ${step.fields.join(', ')}`,
    );
    return;
  }
  const backup = await ports.consumerSlices(step.write);
  ports.log(
    `set ${step.write.changes.map((c) => `consumers.${c.consumerId}`).join(', ')} in ${step.write.path} (values not shown; backup: ${backup})`,
  );
}
