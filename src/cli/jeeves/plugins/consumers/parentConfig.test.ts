/**
 * Tests for reading a parent component's config: the slice classification
 * (`noFile`, `unreadable`, `ok`), the config path, and the node file reader.
 */

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { useTempDir } from '../../../../test/tempDir.js';
import {
  nodeReadTextFile,
  parentConfigPath,
  type ParentSlice,
  parseParentSlice,
} from './parentConfig.js';

const ID = 'jeeves-alpha-openclaw';

describe('parseParentSlice', () => {
  it.each<[string, string | undefined, ParentSlice]>([
    ['no file', undefined, { kind: 'noFile' }],
    ['invalid JSON', '{', { kind: 'unreadable', reason: 'is not valid JSON' }],
    [
      'a JSON array',
      '[]',
      { kind: 'unreadable', reason: 'is not a JSON object' },
    ],
    [
      'a JSON string',
      '"x"',
      { kind: 'unreadable', reason: 'is not a JSON object' },
    ],
    [
      'consumers that is not an object',
      '{"consumers":[]}',
      {
        kind: 'unreadable',
        reason: 'has a consumers key that is not an object',
      },
    ],
    [
      'a slice that is not an object',
      `{"consumers":{"${ID}":"x"}}`,
      {
        kind: 'unreadable',
        reason: `has a consumers.${ID} that is not an object`,
      },
    ],
    ['no consumers key', '{"port":1}', { kind: 'ok' }],
    ['consumers without this id', '{"consumers":{"other":{}}}', { kind: 'ok' }],
    [
      'a slice',
      `{"consumers":{"${ID}":{"key":"k"}}}`,
      { kind: 'ok', slice: { key: 'k' } },
    ],
  ])('classifies %s', (_name, text, expected) => {
    expect(parseParentSlice(text, ID)).toEqual(expected);
  });
});

describe('parentConfigPath', () => {
  it('is <configRoot>/jeeves-<parent>/config.json', () => {
    expect(parentConfigPath('/cfg', 'server')).toBe(
      join('/cfg', 'jeeves-server', 'config.json'),
    );
  });
});

describe('nodeReadTextFile', () => {
  const dir = useTempDir('jeeves-parent-config-');

  it('reads an existing file', () => {
    const path = join(dir(), 'config.json');
    writeFileSync(path, '{"a":1}');
    expect(nodeReadTextFile(path)).toBe('{"a":1}');
  });

  it('returns undefined for a missing file', () => {
    expect(nodeReadTextFile(join(dir(), 'missing.json'))).toBeUndefined();
  });
});
