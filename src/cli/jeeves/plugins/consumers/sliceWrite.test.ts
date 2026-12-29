/**
 * Tests for writing consumer slices into a parent config: the text rewrite
 * (only the planned slices) and the writer (re-check, backup before write),
 * with a fake filesystem port and once on a real temp dir.
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { useTempDir } from '../../../../test/tempDir.js';
import {
  backupPath,
  createConsumerSliceWriter,
  setSlicesInText,
  type SliceFiles,
  type SliceFileWrite,
} from './sliceWrite.js';

const ALPHA = 'jeeves-alpha-openclaw';
const BETA = 'jeeves-beta-openclaw';
const NOW = new Date('2026-12-02T03:04:05.678Z');

describe('setSlicesInText', () => {
  it(
    'keeps a final newline and replaces only the planned slices',
    {
      meta: {
        harm: 'data-loss',
        catches:
          "Writing one consumer's settings changes another consumer's settings or the rest of the server's config.",
      },
    },
    () => {
      const text = `${JSON.stringify(
        { consumers: { [BETA]: { k: 'b' }, [ALPHA]: { k: 'old' } }, port: 1 },
        null,
        2,
      )}\n`;
      const out = setSlicesInText(
        text,
        [{ consumerId: ALPHA, next: { k: 'new' } }],
        'f',
      );
      expect(out).toBe(
        `${JSON.stringify(
          { consumers: { [BETA]: { k: 'b' }, [ALPHA]: { k: 'new' } }, port: 1 },
          null,
          2,
        )}\n`,
      );
    },
  );
});

/**
 * A fake filesystem holding one file, recording each call.
 *
 * @param content - The file's content.
 * @returns The port and its event log.
 */
function fakeFiles(content: string): { files: SliceFiles; events: string[] } {
  const events: string[] = [];
  const files: SliceFiles = {
    read: (path) => {
      events.push(`read ${path}`);
      return content;
    },
    copyNew: (src, dest) => {
      events.push(`copy ${src} ${dest}`);
    },
    writeAtomic: (path, next) => {
      events.push(`write ${path} ${next}`);
    },
    withLock: (path, fn) => {
      events.push(`lock ${path}`);
      return Promise.resolve().then(fn);
    },
  };
  return { files, events };
}

const write = (
  changes: SliceFileWrite['changes'],
  path = '/cfg/config.json',
): SliceFileWrite => ({ path, parent: 'server', changes, set: [] });

describe('createConsumerSliceWriter (fake files)', () => {
  it(
    'refuses when a planned slice changed since the plan',
    {
      meta: {
        harm: 'data-loss',
        catches:
          "An edit that someone made to the server's config during the install is overwritten.",
      },
    },
    async () => {
      const { files, events } = fakeFiles(
        `{"consumers":{"${ALPHA}":{"k":"edited"}}}`,
      );
      await expect(
        createConsumerSliceWriter(
          files,
          () => NOW,
        )(
          write([
            { consumerId: ALPHA, expected: { k: 'old' }, next: { k: 'v' } },
          ]),
        ),
      ).rejects.toThrow('changed since the plan was made');
      expect(events).toEqual([
        'lock /cfg/config.json',
        'read /cfg/config.json',
      ]);
    },
  );

  it(
    'refuses a file that is no longer valid JSON without echoing it',
    {
      meta: {
        harm: 'secrets',
        catches:
          'The error about a broken server config prints a part of it, keys included.',
      },
    },
    async () => {
      const { files, events } = fakeFiles('{"consumers":{"x":{"key":"s3cr3t"');
      const error: unknown = await createConsumerSliceWriter(
        files,
        () => NOW,
      )(write([{ consumerId: ALPHA, next: { k: 'v' } }])).catch(
        (e: unknown) => e,
      );
      expect(String(error)).toContain(
        '/cfg/config.json is not valid JSON; nothing was written.',
      );
      expect(String(error)).not.toContain('s3cr3t');
      expect(error instanceof Error && error.cause).toBeUndefined();
      expect(events).toEqual([
        'lock /cfg/config.json',
        'read /cfg/config.json',
      ]);
    },
  );
});

describe('createConsumerSliceWriter (node files)', () => {
  const dir = useTempDir('jeeves-slice-write-');

  it(
    'backs up the file and writes the slices atomically',
    {
      meta: {
        harm: 'data-loss',
        catches:
          "The server's config is changed without the backup that the command promises.",
      },
    },
    async () => {
      const path = join(dir(), 'config.json');
      const original = '{\n  "port": 1\n}\n';
      writeFileSync(path, original);
      const backup = await createConsumerSliceWriter(
        undefined,
        () => NOW,
      )(write([{ consumerId: ALPHA, next: { k: 'v' } }], path));
      expect(backup).toBe(backupPath(path, NOW));
      expect(readFileSync(backup, 'utf-8')).toBe(original);
      expect(JSON.parse(readFileSync(path, 'utf-8'))).toEqual({
        port: 1,
        consumers: { [ALPHA]: { k: 'v' } },
      });
      expect(existsSync(`${path}.lock`)).toBe(false);
    },
  );

  it(
    'never overwrites an existing backup',
    {
      meta: {
        harm: 'data-loss',
        catches: 'A second write replaces the backup of the original config.',
      },
    },
    async () => {
      const path = join(dir(), 'config.json');
      writeFileSync(path, '{}');
      writeFileSync(backupPath(path, NOW), 'earlier backup');
      await expect(
        createConsumerSliceWriter(
          undefined,
          () => NOW,
        )(write([{ consumerId: ALPHA, next: {} }], path)),
      ).rejects.toThrow();
      expect(readFileSync(path, 'utf-8')).toBe('{}');
      expect(readFileSync(backupPath(path, NOW), 'utf-8')).toBe(
        'earlier backup',
      );
    },
  );
});
