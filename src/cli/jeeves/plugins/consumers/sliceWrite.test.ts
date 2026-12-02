/**
 * Tests for writing consumer slices into a parent config: indentation
 * detection, the backup path, the text rewrite (only the planned slices,
 * formatting kept), and the writer (lock, re-check, backup before write),
 * with a fake filesystem port and once on a real temp dir.
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { useTempDir } from '../../../../test/tempDir.js';
import {
  backupPath,
  createConsumerSliceWriter,
  detectIndent,
  setSlicesInText,
  type SliceFiles,
  type SliceFileWrite,
} from './sliceWrite.js';

const ALPHA = 'jeeves-alpha-openclaw';
const BETA = 'jeeves-beta-openclaw';
const NOW = new Date('2026-12-02T03:04:05.678Z');

describe('detectIndent', () => {
  it.each([
    ['single-line JSON', '{"a":1}\n', ''],
    ['tabs', '{\n\t"a": 1\n}', '\t'],
    ['four spaces', '{\r\n    "a": 1\r\n}', '    '],
    ['no indented line', '{\n"a": 1\n}', '  '],
  ])('detects %s', (_name, text, indent) => {
    expect(detectIndent(text)).toBe(indent);
  });
});

describe('backupPath', () => {
  it('appends a compact UTC timestamp', () => {
    expect(backupPath('/cfg/config.json', NOW)).toBe(
      '/cfg/config.json.bak-20261202T030405678Z',
    );
  });
});

describe('setSlicesInText', () => {
  it('keeps indentation, CRLF, a missing final newline and key order', () => {
    const text = '{\r\n    "b": 1,\r\n    "a": 2\r\n}';
    const out = setSlicesInText(
      text,
      [{ consumerId: ALPHA, next: { k: 'v' } }],
      'f',
    );
    expect(out).toBe(
      JSON.stringify(
        { b: 1, a: 2, consumers: { [ALPHA]: { k: 'v' } } },
        null,
        4,
      ).replace(/\n/g, '\r\n'),
    );
  });

  it('keeps a final newline and replaces only the planned slices', () => {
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
  });

  it.each([
    ['a file that is not an object', '[1]', 'f is not a JSON object'],
    [
      'consumers that is not an object',
      '{"consumers":[]}',
      'consumers in f is not an object',
    ],
  ])('throws for %s', (_name, text, message) => {
    expect(() => setSlicesInText(text, [], 'f')).toThrow(message);
  });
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
  it('locks, re-reads, backs up, then writes', async () => {
    const { files, events } = fakeFiles('{"consumers":{"x":{}}}');
    const backup = await createConsumerSliceWriter(
      files,
      () => NOW,
    )(write([{ consumerId: ALPHA, next: { k: 'v' } }]));
    expect(backup).toBe('/cfg/config.json.bak-20261202T030405678Z');
    expect(events).toEqual([
      'lock /cfg/config.json',
      'read /cfg/config.json',
      `copy /cfg/config.json ${backup}`,
      `write /cfg/config.json {"consumers":{"x":{},"${ALPHA}":{"k":"v"}}}`,
    ]);
  });

  it('accepts a planned new slice in a file without consumers', async () => {
    const { files, events } = fakeFiles('{"port":1}');
    await createConsumerSliceWriter(
      files,
      () => NOW,
    )(write([{ consumerId: ALPHA, next: { k: 'v' } }]));
    expect(events.at(-1)).toBe(
      `write /cfg/config.json {"port":1,"consumers":{"${ALPHA}":{"k":"v"}}}`,
    );
  });

  it.each([
    [
      'a planned slice changed',
      `{"consumers":{"${ALPHA}":{"k":"edited"}}}`,
      { k: 'old' },
    ],
    ['a new slice appeared', `{"consumers":{"${ALPHA}":{"k":"x"}}}`, undefined],
  ])('refuses when %s since the plan', async (_name, content, expected) => {
    const { files, events } = fakeFiles(content);
    const change = {
      consumerId: ALPHA,
      ...(expected ? { expected } : {}),
      next: { k: 'v' },
    };
    await expect(
      createConsumerSliceWriter(
        files,
        () => NOW,
      )(write([change, { consumerId: BETA, next: {} }])),
    ).rejects.toThrow(
      `consumers.${ALPHA} in /cfg/config.json changed since the plan was made; nothing was written.`,
    );
    expect(events).toEqual(['lock /cfg/config.json', 'read /cfg/config.json']);
  });

  it('refuses a file that is no longer valid JSON without echoing it (review 1)', async () => {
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
    expect(events).toEqual(['lock /cfg/config.json', 'read /cfg/config.json']);
  });
});

describe('createConsumerSliceWriter (node files)', () => {
  const dir = useTempDir('jeeves-slice-write-');

  it('backs up the file and writes the slices atomically', async () => {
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
  });

  it('stamps the backup with the current time by default', async () => {
    const path = join(dir(), 'config.json');
    writeFileSync(path, '{}');
    const before = Date.now();
    const backup = await createConsumerSliceWriter()(
      write([{ consumerId: ALPHA, next: {} }], path),
    );
    expect(backup).toMatch(/config\.json\.bak-\d{8}T\d{9}Z$/);
    expect(backup >= backupPath(path, new Date(before))).toBe(true);
  });

  it('never overwrites an existing backup', async () => {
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
    expect(readFileSync(backupPath(path, NOW), 'utf-8')).toBe('earlier backup');
  });
});
