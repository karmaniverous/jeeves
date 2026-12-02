/**
 * Write consumer slices (`consumers.<consumerId>`) into a parent component's
 * config file: lock, re-check, timestamped backup, atomic write. Only
 * `jeeves install`/`jeeves update` call this.
 *
 * @remarks
 * - Locked with core `withFileLock` (`<file>.lock`), then the file is re-read
 *   and each slice must still be what the plan read (compared as JSON);
 *   otherwise nothing is written. The lock serializes `jeeves` CLI runs.
 *   Core's config-apply handler does not take it, so against a service's own
 *   `POST /config/apply` the re-check narrows the window rather than closing
 *   it (a later version can make the handler take the same lock).
 * - Backup first: a copy beside the file, `config.json.bak-<UTC timestamp>`,
 *   never overwriting an existing file. One write per file, however many of
 *   its consumers change, so one backup.
 * - Only the planned slices change. The Jeeves services read this file with
 *   `JSON.parse` (no comments possible) and core's config-apply endpoint
 *   already rewrites it with `JSON.stringify`, so the file is re-serialized
 *   the same way, keeping key order, the detected indentation, line endings
 *   and final newline. A new `consumers` key or slice is appended.
 * - Written with core `atomicWrite` (temp file + rename) with the original
 *   file mode applied to the temp file before the rename.
 *
 * @module
 */

import { constants, copyFileSync, readFileSync, statSync } from 'node:fs';

import { withFileLock } from '../../../../managed/fileLock.js';
import { atomicWrite } from '../../../../managed/fileOps.js';
import { isRecord } from '../../../../utils.js';

/** One planned slice change. */
export interface SliceChange {
  /** Consumer plugin id. */
  consumerId: string;
  /** The slice as read when planning (undefined: none). */
  expected?: Record<string, unknown>;
  /** The slice to write (may hold secrets). */
  next: Record<string, unknown>;
}

/** A planned write of one parent config file. */
export interface SliceFileWrite {
  /** Parent config file. */
  path: string;
  /** Parent component name. */
  parent: string;
  /** Slices to set. */
  changes: SliceChange[];
  /** What the write sets, per consumer, for display (no values). */
  set: string[];
}

/** Filesystem port of the writer. */
export interface SliceFiles {
  /** Read a UTF-8 file. */
  read: (path: string) => string;
  /** Copy a file; fail if the destination exists. */
  copyNew: (src: string, dest: string) => void;
  /** Replace a file atomically, keeping its mode. */
  writeAtomic: (path: string, content: string) => void;
  /** Run `fn` holding the file's lock. */
  withLock: (path: string, fn: () => void) => Promise<void>;
}

/** Writes a planned file change; returns the backup path. */
export type ConsumerSliceWriter = (write: SliceFileWrite) => Promise<string>;

/**
 * Backup path for a file at a moment.
 *
 * @param path - Original file.
 * @param now - Moment.
 * @returns `<path>.bak-YYYYMMDDTHHMMSSmmmZ`.
 */
export const backupPath = (path: string, now: Date): string =>
  `${path}.bak-${now.toISOString().replace(/[-:.]/g, '')}`;

/**
 * Indentation of a JSON text for `JSON.stringify`.
 *
 * @param text - JSON text.
 * @returns The first indented line's leading whitespace, `''` for
 *   single-line JSON, or two spaces.
 */
export function detectIndent(text: string): string {
  if (!text.trim().includes('\n')) return '';
  return /\n([ \t]+)\S/.exec(text)?.[1] ?? '  ';
}

/** The parsed file, or an error naming it. */
function parseObject(text: string, path: string): Record<string, unknown> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    // V8's message quotes the text around the error, which may be a secret.
    throw new Error(`${path} is not valid JSON; nothing was written.`);
  }
  if (!isRecord(raw)) throw new Error(`${path} is not a JSON object`);
  return raw;
}

/**
 * Set consumer slices in parent config text, changing nothing else.
 *
 * @param text - Current file content (a JSON object).
 * @param changes - Slices to set.
 * @param path - File path (for messages).
 * @returns New content (same indentation, line endings and final newline).
 * @throws Error when the text is not a JSON object or `consumers` isn't one.
 */
export function setSlicesInText(
  text: string,
  changes: readonly SliceChange[],
  path: string,
): string {
  const raw = parseObject(text, path);
  const current = raw['consumers'] ?? {};
  if (!isRecord(current)) {
    throw new Error(`consumers in ${path} is not an object`);
  }
  const consumers: Record<string, unknown> = { ...current };
  for (const { consumerId, next } of changes) consumers[consumerId] = next;
  raw['consumers'] = consumers;
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const body = JSON.stringify(raw, null, detectIndent(text));
  const trailing = /\r?\n$/.test(text) ? eol : '';
  return body.replace(/\n/g, eol) + trailing;
}

/** Consumers whose slice in the file is no longer the planned one. */
function changedSince(text: string, write: SliceFileWrite): string[] {
  const raw = parseObject(text, write.path);
  const consumers = isRecord(raw['consumers']) ? raw['consumers'] : {};
  return write.changes
    .filter(
      (c) =>
        JSON.stringify(consumers[c.consumerId]) !== JSON.stringify(c.expected),
    )
    .map((c) => c.consumerId);
}

/**
 * Back up the parent config and set the slices, under the file lock.
 *
 * @param files - Filesystem port.
 * @param write - Planned write.
 * @param now - Clock (backup timestamp).
 * @returns The backup path.
 * @throws Error when a slice changed since the plan (nothing written).
 */
async function writeSlices(
  files: SliceFiles,
  write: SliceFileWrite,
  now: () => Date,
): Promise<string> {
  let backup = '';
  await files.withLock(write.path, () => {
    const text = files.read(write.path);
    const changed = changedSince(text, write);
    if (changed.length > 0) {
      throw new Error(
        `${changed.map((id) => `consumers.${id}`).join(', ')} in ${write.path} changed since the plan was made; nothing was written. Re-run the command.`,
      );
    }
    const next = setSlicesInText(text, write.changes, write.path);
    backup = backupPath(write.path, now());
    files.copyNew(write.path, backup);
    files.writeAtomic(write.path, next);
  });
  return backup;
}

/** Node adapter for {@link SliceFiles}. */
const nodeSliceFiles: SliceFiles = {
  read: (path) => readFileSync(path, 'utf-8'),
  copyNew: (src, dest) => {
    copyFileSync(src, dest, constants.COPYFILE_EXCL);
  },
  writeAtomic: (path, content) => {
    atomicWrite(path, content, { mode: statSync(path).mode & 0o777 });
  },
  withLock: (path, fn) => withFileLock(path, fn),
};

/**
 * Production {@link ConsumerSliceWriter}.
 *
 * @param files - Filesystem port.
 * @param now - Clock.
 * @returns The writer.
 */
export const createConsumerSliceWriter =
  (
    files: SliceFiles = nodeSliceFiles,
    now: () => Date = () => new Date(),
  ): ConsumerSliceWriter =>
  (write) =>
    writeSlices(files, write, now);
