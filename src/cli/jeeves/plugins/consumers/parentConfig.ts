/**
 * Read a parent component's config file and a consumer's slice in it
 * (`consumers.<consumerId>`), read-only, classified rather than guessed at.
 *
 * @remarks
 * The parent's config is `<configRoot>/jeeves-<parent>/config.json`, parsed
 * with `JSON.parse` as the Jeeves services do. The result is:
 * - `noFile`: the file does not exist (or can't be read);
 * - `unreadable`: the file is not a JSON object, or its `consumers` or the
 *   slice is present but not an object (nothing can be written there);
 * - `ok`: the slice, or undefined when there is none yet.
 *
 * @module
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { isRecord } from '../../../../utils.js';

/** Reads a text file; undefined when it does not exist or can't be read. */
export type ReadTextFile = (path: string) => string | undefined;

/** What a parent config says about one consumer's slice. */
export type ParentSlice =
  | { kind: 'noFile' }
  | { kind: 'unreadable'; reason: string }
  | { kind: 'ok'; slice?: Record<string, unknown> };

/**
 * Path of a parent component's config under a platform config root.
 *
 * @param configRoot - Platform config root.
 * @param parent - Parent component name.
 * @returns `<configRoot>/jeeves-<parent>/config.json`.
 */
export const parentConfigPath = (configRoot: string, parent: string): string =>
  join(configRoot, `jeeves-${parent}`, 'config.json');

/**
 * Classify parent config text for one consumer.
 *
 * @param text - File content, or undefined when there is no file.
 * @param consumerId - Consumer plugin id.
 * @returns The slice state.
 */
export function parseParentSlice(
  text: string | undefined,
  consumerId: string,
): ParentSlice {
  if (text === undefined) return { kind: 'noFile' };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { kind: 'unreadable', reason: 'is not valid JSON' };
  }
  if (!isRecord(raw)) {
    return { kind: 'unreadable', reason: 'is not a JSON object' };
  }
  const consumers = raw['consumers'];
  if (consumers === undefined) return { kind: 'ok' };
  if (!isRecord(consumers)) {
    return {
      kind: 'unreadable',
      reason: 'has a consumers key that is not an object',
    };
  }
  const slice = consumers[consumerId];
  if (slice === undefined) return { kind: 'ok' };
  if (!isRecord(slice)) {
    return {
      kind: 'unreadable',
      reason: `has a consumers.${consumerId} that is not an object`,
    };
  }
  return { kind: 'ok', slice };
}

/** Node adapter for {@link ReadTextFile}. */
export const nodeReadTextFile: ReadTextFile = (path) => {
  try {
    return readFileSync(path, 'utf-8');
  } catch {
    return undefined;
  }
};
