/**
 * Reading one part file for `composeContent`: real-path containment, the
 * 256 KiB cap, front matter stripped, an optional section selected, and at
 * runtime a freshness cache keyed on path, size and modification time.
 *
 * @module
 */

import type { Stats } from 'node:fs';
import { readFile, realpath, stat } from 'node:fs/promises';

import { isInside, type Missing } from './locate.js';
import {
  normalizeText,
  selectHeading,
  stripFrontMatter,
} from './markdownText.js';

/** Largest part file read, in bytes (256 KiB). */
export const MAX_PART_BYTES = 256 * 1024;

/** A cached file: its text (front matter stripped) and what it was read at. */
interface CacheEntry {
  size: number;
  mtimeMs: number;
  text: string;
}

/** Runtime cache: real path to entry. */
const cache = new Map<string, CacheEntry>();

/** Forget every cached file (tests). */
export function clearPartCache(): void {
  cache.clear();
}

/** What to read and how. */
export interface PartRead {
  /** Absolute file path. */
  file: string;
  /** Folder the file's real path must stay inside (a package part). */
  within?: string;
  /** Heading of the section to take. */
  heading?: string;
  /** Use the freshness cache (runtime). */
  cached: boolean;
}

/**
 * Read a part file.
 *
 * @param read - The file and options.
 * @returns The part's text, or why it is missing.
 */
export async function readPart(read: PartRead): Promise<string | Missing> {
  let real: string;
  let info: Stats;
  try {
    real = await realpath(read.file);
    if (
      read.within !== undefined &&
      !isInside(await realpath(read.within), real)
    )
      return {
        missing: `${read.file} links outside the package; rejected`,
        fault: true,
      };
    info = await stat(real);
  } catch {
    return { missing: `${read.file} not found` };
  }
  if (!info.isFile()) return { missing: `${read.file} is not a file` };
  if (info.size > MAX_PART_BYTES)
    return {
      missing: `${read.file} is ${String(info.size)} bytes, over the ${String(MAX_PART_BYTES)}-byte cap`,
      fault: true,
    };
  let entry = read.cached ? cache.get(real) : undefined;
  if (entry?.size !== info.size || entry.mtimeMs !== info.mtimeMs) {
    let raw: string;
    try {
      raw = await readFile(real, 'utf8');
    } catch {
      return { missing: `${read.file} is unreadable`, fault: true };
    }
    const text = stripFrontMatter(normalizeText(raw));
    entry = { size: info.size, mtimeMs: info.mtimeMs, text };
    if (read.cached) cache.set(real, entry);
  }
  if (read.heading === undefined) return entry.text;
  return (
    selectHeading(entry.text, read.heading) ?? {
      missing: `no heading "${read.heading}" in ${read.file}`,
    }
  );
}
