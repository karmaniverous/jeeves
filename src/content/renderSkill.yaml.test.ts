/**
 * `renderSkill` output read by a real YAML parser, under YAML 1.2 and 1.1:
 * every name, description, key and value comes back exactly as given.
 *
 * @module
 */

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import type { JsonValue } from './jsonValue.js';
import { renderSkill } from './renderSkill.js';

/** The front matter of a rendered skill, parsed as YAML. */
const frontMatter = (text: string, version: '1.1' | '1.2'): unknown => {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!match) throw new Error('no front matter');
  return parse(match[1], { version, uniqueKeys: true });
};

const AMBIGUOUS_KEYS = [
  'null',
  'Null',
  'NULL',
  'true',
  'True',
  'FALSE',
  'yes',
  'Yes',
  'no',
  'on',
  'ON',
  'off',
  'y',
  'Y',
  'n',
];

describe('renderSkill output through a YAML parser', () => {
  it.each(['1.1', '1.2'] as const)(
    'reads back every field exactly (YAML %s)',
    (version) => {
      const frontmatter: Record<string, JsonValue> = {
        license: 'MIT',
        'allowed-tools': ['Read', 'Grep'],
        metadata: { a: 1, b: [true, null], c: 'x: y # z', d: 'yes' },
        count: 2.5,
        flag: false,
        none: null,
        quote: 'He said "hi" \\   then left',
        ...Object.fromEntries(AMBIGUOUS_KEYS.map((k) => [k, k])),
      };
      const description = 'Uses: a "quoted" #tag, and - more: yes.';
      const text = renderSkill({
        name: 'jeeves-server',
        description,
        body: 'Body',
        frontmatter,
      });
      expect(frontMatter(text, version)).toEqual({
        name: 'jeeves-server',
        description,
        ...frontmatter,
      });
    },
  );

  it.each(['123', '1e5', '0x1f', '0o17', 'null', 'yes', 'on', 'y', 'n'])(
    'reads the name %s back as a string under YAML 1.1 and 1.2',
    (name) => {
      const text = renderSkill({ name, description: 'D.', body: '' });
      for (const version of ['1.1', '1.2'] as const)
        expect(frontMatter(text, version)).toEqual({
          name,
          description: 'D.',
        });
    },
  );
});
