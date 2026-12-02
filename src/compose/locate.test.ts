/**
 * Locating for `composeContent`, table-driven: `fromPath`, the name-or-path
 * rule, `isInside`, `partFile` (map lookup and containment), `packageIn`
 * and `packageFrom`.
 *
 * @module
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  fromPath,
  isInside,
  isPathRef,
  packageFrom,
  packageIn,
  partFile,
} from './locate.js';

let root: string;
let pkg: string;

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'jeeves-locate-'));
  pkg = join(root, 'app', 'node_modules', '@s', 'p');
  mkdirSync(pkg, { recursive: true });
  writeFileSync(
    join(pkg, 'package.json'),
    JSON.stringify({ jeeves: { content: { a: 'content/a.md' } } }),
  );
  mkdirSync(join(root, 'app', 'src', 'deep'), { recursive: true });
});
afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('fromPath', () => {
  it('turns a file URL into a path and resolves a path', () => {
    const file = join(root, 'x.js');
    expect(fromPath(pathToFileURL(file).href)).toBe(file);
    expect(fromPath('rel')).toBe(resolve('rel'));
  });
});

describe('isPathRef', () => {
  it.each([
    ['skills/a/SKILL.md', true],
    ['a.md', true],
    ['a/b', true],
    ['intro', false],
    ['intro.MD', false],
  ])('%s is a path: %s', (ref, expected) => {
    expect(isPathRef(ref)).toBe(expected);
  });
});

describe('isInside', () => {
  it.each([
    ['the folder itself', '.', true],
    ['a file in it', 'a.md', true],
    ['a name starting with two dots', '..notes.md', true],
    ['a folder starting with two dots', join('..drafts', 'a.md'), true],
    ['the parent', '..', false],
    ['a sibling', join('..', 'other', 'a.md'), false],
  ])('%s', (_, rel, expected) => {
    expect(isInside(root, resolve(root, rel))).toBe(expected);
  });

  it.runIf(process.platform === 'win32')('another drive is outside', () => {
    const other = root.toUpperCase().startsWith('Z:') ? 'Y:\\a.md' : 'Z:\\a.md';
    expect(isInside(root, other)).toBe(false);
  });
});

describe('partFile', () => {
  it.each([
    ['a mapped name', 'a', join('content', 'a.md')],
    ['a path', 'skills/x/SKILL.md', join('skills', 'x', 'SKILL.md')],
    ['a path that stays inside', 'x/../y.md', 'y.md'],
    ['a two-dot file name', '..notes.md', '..notes.md'],
  ])('%s resolves inside the package', (_, ref, rel) => {
    expect(partFile(pkg, ref)).toBe(join(pkg, rel));
  });

  it.each([
    ['an unmapped name', 'b', 'no part "b" in jeeves.content'],
    ['a parent path', '../a.md', 'leaves the package'],
    ['a POSIX absolute path', '/etc/a.md', 'absolute path'],
    ['a drive path', 'C:\\a.md', 'absolute path'],
    ['a UNC path', '\\\\host\\share\\a.md', 'absolute path'],
  ])('%s is missing', (_, ref, why) => {
    expect(partFile(pkg, ref)).toEqual({
      missing: expect.stringContaining(why) as string,
      ...(why === 'no part "b" in jeeves.content' ? {} : { fault: true }),
    });
  });
});

describe('packageIn and packageFrom', () => {
  it('find a package under a node_modules folder, walking up from a start', () => {
    const nodeModules = join(root, 'app', 'node_modules');
    expect(packageIn('@s/p', nodeModules)).toBe(pkg);
    expect(packageIn('@s/q', nodeModules)).toBeUndefined();
    expect(packageFrom('@s/p', join(root, 'app', 'src', 'deep'))).toBe(pkg);
    expect(
      packageFrom('@s/q', join(root, 'app', 'src', 'deep')),
    ).toBeUndefined();
  });
});
