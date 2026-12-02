/**
 * Test fixtures for `composeContent`: a temporary installation with a
 * global root and a local app, holding a Markdown-only content package
 * (`SKILL.md` folders, no map) and one with a `jeeves.content` map. Writes
 * under the OS temp directory; used by tests only.
 *
 * @module
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

import type { ContentLogger } from './types.js';

/** Markdown-only package name (no map). */
export const SKILLS = '@fixture/skills';
/** Package with a `jeeves.content` map. */
export const MAPPED = '@fixture/mapped';

/** The skill file both copies of {@link SKILLS} ship, by origin. */
export function skillText(origin: string): string {
  return [
    '---',
    'name: alpha',
    'description: Alpha.',
    '---',
    `# Alpha (${origin})`,
    '',
    'Intro.',
    '',
    '## Usage ##',
    '',
    'Use it.',
    '',
    '```md',
    '# Not a heading',
    '## Usage',
    '```',
    '',
    '### Detail',
    '',
    'Detail text.',
    '',
    '## Limits',
    '',
    'None.',
    '',
  ].join('\n');
}

/** A fixture installation. */
export interface Fixture {
  /** Temporary folder holding everything. */
  root: string;
  /** Global `node_modules` (pass as `globalRoot`). */
  global: string;
  /** The evaluating app's folder. */
  app: string;
  /** `from` for the app (a file URL inside it). */
  from: string;
  /** Write a file under {@link Fixture.root}, creating folders. */
  write: (path: string, text: string) => string;
  /** Remove everything. */
  remove: () => void;
}

/**
 * Create a fixture installation: `@fixture/skills` installed globally and
 * locally (texts differ by origin), `@fixture/mapped` locally with a map and
 * globally with a map naming a different file.
 *
 * @returns The fixture.
 */
export function createFixture(): Fixture {
  const root = mkdtempSync(join(tmpdir(), 'jeeves-content-'));
  const write = (path: string, text: string): string => {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
    return file;
  };
  const pkg = (dir: string, name: string, extra: object = {}): void => {
    write(
      join(dir, 'package.json'),
      JSON.stringify({ name, version: '1.0.0', ...extra }),
    );
  };
  for (const [origin, dir] of [
    ['global', 'global/@fixture/skills'],
    ['local', 'app/node_modules/@fixture/skills'],
  ] as const) {
    pkg(dir, SKILLS);
    write(join(dir, 'skills/alpha/SKILL.md'), skillText(origin));
    write(
      join(dir, 'skills/alpha/references/notes.md'),
      `Notes (${origin}).\n`,
    );
  }
  const map = {
    intro: 'content/intro.md',
    escape: '../outside.md',
    absolute: '/etc/passwd',
    driveAbsolute: 'C:\\outside.md',
    gone: 'content/gone.md',
    notAString: 42,
    empty: '',
  };
  pkg('app/node_modules/@fixture/mapped', MAPPED, { jeeves: { content: map } });
  for (const dir of ['global', 'app/node_modules']) {
    pkg(`${dir}/@fixture/odd-map`, '@fixture/odd-map', {
      jeeves: { content: ['a.md'] },
    });
    write(`${dir}/@fixture/odd-map/a.md`, 'A.\n');
  }
  write(
    'app/node_modules/@fixture/mapped/content/intro.md',
    'Intro (local).\n',
  );
  pkg('global/@fixture/mapped', MAPPED, {
    jeeves: { content: { ...map, intro: 'content/intro-v2.md' } },
  });
  write('global/@fixture/mapped/content/intro-v2.md', 'Intro (global).\n');
  write('app/node_modules/outside.md', 'Outside.\n');
  write('global/outside.md', 'Outside.\n');
  pkg('app', 'app');
  write('app/content/local.md', '---\ntitle: x\n---\nLocal part.\n');
  write('app/src/index.js', '');
  return {
    root,
    global: join(root, 'global'),
    app: join(root, 'app'),
    from: pathToFileURL(join(root, 'app/src/index.js')).href,
    write,
    remove: () => {
      rmSync(root, { recursive: true, force: true });
    },
  };
}

/** A logger that records what it is given. */
export interface RecordingLogger extends ContentLogger {
  infos: string[];
  warns: string[];
}

/** Create a {@link RecordingLogger}. */
export function recordingLogger(): RecordingLogger {
  const infos: string[] = [];
  const warns: string[] = [];
  return {
    infos,
    warns,
    info: (message) => {
      infos.push(message);
    },
    warn: (message) => {
      warns.push(message);
    },
  };
}
