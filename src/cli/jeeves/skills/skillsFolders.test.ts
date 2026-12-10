import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { discoverSkillNames, maxSkillDepth } from './skillsFolders.js';

let root: string;

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'jeeves-shadow-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

/** Write `<dir>/SKILL.md`, with frontmatter naming `name` unless omitted. */
function skill(dir: string, name?: string): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    path.join(dir, 'SKILL.md'),
    name === undefined
      ? '# no frontmatter\n'
      : `---\nname: ${name}\ndescription: test skill\n---\n\n# ${name}\n`,
  );
}

describe('discoverSkillNames', () => {
  it('finds flat and grouped skills, named by frontmatter or folder', () => {
    skill(path.join(root, 'jeeves-platform'), 'jeeves-platform');
    skill(path.join(root, 'group', 'jeeves-coding'), 'jeeves-coding');
    skill(path.join(root, 'renamed-folder'), 'jeeves-specs');
    skill(path.join(root, 'bare'));

    expect(discoverSkillNames(root)).toEqual([
      'bare',
      'jeeves-coding',
      'jeeves-platform',
      'jeeves-specs',
    ]);
  });

  it('searches 6 levels below a root named skills, as OpenClaw does', () => {
    const skills = path.join(root, 'skills');
    skill(path.join(skills, 'outer'), 'outer');
    skill(path.join(skills, 'outer', 'inner'), 'inner');
    skill(path.join(skills, 'a', 'b', 'c', 'd', 'e', 'six'), 'six');
    skill(path.join(skills, 'a', 'b', 'c', 'd', 'e', 'f', 'seven'), 'seven');

    expect(maxSkillDepth(skills)).toBe(6);
    expect(discoverSkillNames(skills, true)).toEqual(['outer', 'six']);
  });

  it('searches any non-extraDirs source 6 levels deep, whatever its name', () => {
    const workshop = path.join(root, 'workshop-skills');
    skill(path.join(workshop, 'a', 'b', 'c', 'd', 'e', 'six'), 'six');

    expect(discoverSkillNames(workshop)).toEqual(['six']);
  });

  it('searches 2 levels below an extraDirs root not named skills, as OpenClaw does', () => {
    const general = path.join(root, 'skills', 'general');
    skill(path.join(general, 'flat'), 'flat');
    skill(path.join(general, 'group', 'two'), 'two');
    skill(path.join(general, 'group', 'deeper', 'three'), 'three');

    expect(maxSkillDepth(general)).toBe(2);
    expect(discoverSkillNames(general, true)).toEqual(['flat', 'two']);
  });

  it("searches an extraDirs root's nested skills/ folder 6 levels deep, as OpenClaw does", () => {
    const pkg = path.join(root, 'pkg');
    skill(path.join(pkg, 'skills', 'grp', 'jeeves-coding'), 'jeeves-coding');
    skill(path.join(pkg, 'skills', 'a', 'b', 'c', 'd', 'e', 'six'), 'six');
    skill(path.join(pkg, 'other', 'grp', 'too-deep'), 'too-deep');
    // Only a skills/ folder directly under the root is searched as one.
    skill(path.join(pkg, 'grp', 'skills', 'not-root'), 'not-root');

    expect(discoverSkillNames(pkg, true)).toEqual(['jeeves-coding', 'six']);
  });

  it('gives a non-extraDirs source no nested skills/ exemption: 6 levels from the root', () => {
    const workshop = path.join(root, 'workshop-skills');
    skill(path.join(workshop, 'skills', 'a', 'b', 'c', 'd', 'six'), 'six');
    skill(
      path.join(workshop, 'skills', 'a', 'b', 'c', 'd', 'e', 'seven'),
      'seven',
    );

    expect(discoverSkillNames(workshop)).toEqual(['six']);
  });

  it('follows directory symlinks and junctions, as in plugin-skills/', () => {
    const target = path.join(root, 'elsewhere', 'jeeves-watcher');
    skill(target, 'jeeves-watcher');
    const index = path.join(root, 'plugin-skills');
    mkdirSync(index);
    symlinkSync(target, path.join(index, 'jeeves-watcher'), 'junction');
    writeFileSync(path.join(index, 'stray-file'), 'x');

    expect(discoverSkillNames(index)).toEqual(['jeeves-watcher']);
  });

  it('yields nothing for a missing root', () => {
    expect(discoverSkillNames(path.join(root, 'nope'))).toEqual([]);
  });
});
