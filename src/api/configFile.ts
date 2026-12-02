/**
 * Raw config file I/O for the config apply handler: read the file as a JSON
 * object with its mode, deep-merge a patch, and write atomically keeping the
 * mode (0600 for a new file).
 *
 * @module
 */

import { existsSync, readFileSync, statSync } from 'node:fs';

import { atomicWrite } from '../managed/fileOps.js';

/**
 * Deep-merge two plain objects. Arrays and non-objects are replaced.
 *
 * @param target - Base object.
 * @param source - Object to merge on top.
 * @returns A new merged object.
 */
export function deepMerge(
  target: Record<string, unknown>,
  source: Record<string, unknown>,
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...target };

  for (const key of Object.keys(source)) {
    const tVal = target[key];
    const sVal = source[key];

    if (isPlainObject(tVal) && isPlainObject(sVal)) {
      result[key] = deepMerge(tVal, sVal);
    } else {
      result[key] = sVal;
    }
  }

  return result;
}

/**
 * Check if a value is a plain object (not null, not an array).
 *
 * @param val - Value to check.
 * @returns True if the value is a plain object.
 */
export function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

/** Mode for a config file core creates (it may hold secrets). */
const NEW_CONFIG_MODE = 0o600;

/** Raw config file contents plus the mode to write it back with. */
export interface RawConfigFile {
  /** Parsed JSON object (empty when the file doesn't exist). */
  config: Record<string, unknown>;
  /** Permission bits to give the written file. */
  mode: number;
}

/**
 * Read a JSON config file as a raw object, with its permission bits.
 *
 * @param filePath - Absolute path to the file.
 * @returns The raw object and mode; `{}` and 0600 when the file is missing.
 * @throws Error when the file exists but is not a JSON object, so an apply
 *   never overwrites a file it could not read.
 */
export function readRawConfigFile(filePath: string): RawConfigFile {
  if (!existsSync(filePath)) return { config: {}, mode: NEW_CONFIG_MODE };
  const mode = statSync(filePath).mode & 0o777;
  const parsed: unknown = JSON.parse(readFileSync(filePath, 'utf-8'));
  if (!isPlainObject(parsed)) {
    throw new Error('config file does not contain a JSON object');
  }
  return { config: parsed, mode };
}

/**
 * Write the merged config, keeping the file's mode.
 *
 * @remarks
 * The mode is applied to the temp file before the rename, so a
 * secret-bearing file is never visible with wider permissions. On Windows
 * file modes are advisory, so none is applied there.
 *
 * @param filePath - Absolute path to the file.
 * @param config - Merged raw config object.
 * @param mode - Permission bits to keep.
 */
export function writeRawConfigFile(
  filePath: string,
  config: Record<string, unknown>,
  mode: number,
): void {
  const json = JSON.stringify(config, null, 2) + '\n';
  atomicWrite(filePath, json, process.platform === 'win32' ? {} : { mode });
}
