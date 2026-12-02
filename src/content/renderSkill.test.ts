import { describe, expect, it } from 'vitest';

import { validateSkillFrontmatter } from '../plugin/skillFrontmatter.js';
import type { JsonValue } from './jsonValue.js';
import { renderSkill } from './renderSkill.js';

const base = {
  name: 'jeeves-server',
  description: 'Use the Jeeves server.',
  body: '# Server\n\nText.',
};

describe('renderSkill', () => {
  it('renders front matter, a blank line and the composed body', () => {
    expect(renderSkill(base)).toBe(
      [
        '---',
        'name: jeeves-server',
        'description: >-',
        '  Use the Jeeves server.',
        '---',
        '',
        '# Server',
        '',
        'Text.',
        '',
      ].join('\n'),
    );
  });

  it('normalizes the body like composeMarkdown', () => {
    expect(renderSkill({ ...base, body: '\r\n\r\nA\r\n\r\n' })).toMatch(
      /---\n\nA\n$/,
    );
  });

  it('collapses and trims the description', () => {
    const text = renderSkill({
      ...base,
      description: '  Uses: a "quoted" #tag,\n\tand  more.  ',
    });
    expect(text).toContain(
      'description: >-\n  Uses: a "quoted" #tag, and more.\n',
    );
    expect(validateSkillFrontmatter(text).description).toBe(
      'Uses: a "quoted" #tag, and more.',
    );
  });

  it('writes further fields as one-line JSON in the given order', () => {
    const frontmatter: Record<string, JsonValue> = {
      license: 'MIT',
      'allowed-tools': ['Read', 'Grep'],
      metadata: { a: 1, b: [true, null], c: 'x: y # z' },
      version_2: 2.5,
      flag: false,
      none: null,
    };
    const text = renderSkill({ ...base, frontmatter });
    expect(text.split('\n').slice(4, 10)).toEqual([
      'license: "MIT"',
      'allowed-tools: ["Read","Grep"]',
      'metadata: {"a":1,"b":[true,null],"c":"x: y # z"}',
      'version_2: 2.5',
      'flag: false',
      'none: null',
    ]);
    expect(validateSkillFrontmatter(text)).toEqual({
      name: 'jeeves-server',
      description: 'Use the Jeeves server.',
    });
  });

  it.each([
    '123',
    '1e5',
    '0x1f',
    'null',
    'true',
    'false',
    'yes',
    'no',
    'on',
    'off',
    'y',
    'n',
  ])('quotes the name %s, which YAML would not read as a string', (name) => {
    const text = renderSkill({ ...base, name });
    expect(text).toContain(`name: "${name}"\n`);
    expect(validateSkillFrontmatter(text).name).toBe(name);
  });

  it.each(['a', 'a-b', 'abc-123', 'nullable', 'yes-no', 'x'.repeat(64)])(
    'writes the name %s plain',
    (name) => {
      expect(renderSkill({ ...base, name })).toContain(`name: ${name}\n`);
    },
  );

  it.each(['', 'A', 'a_b', 'a--b', '-a', 'a-', 'a b', 'é', 'x'.repeat(65)])(
    'rejects the name %j',
    (name) => {
      expect(() => renderSkill({ ...base, name })).toThrow(
        /renderSkill: name /,
      );
    },
  );

  it('accepts a 1,024-character description and rejects 1,025', () => {
    expect(() =>
      renderSkill({ ...base, description: 'x'.repeat(1024) }),
    ).not.toThrow();
    expect(() =>
      renderSkill({ ...base, description: ` ${'x'.repeat(1025)} ` }),
    ).toThrow(/description must be at most 1024 characters \(got 1025\)/);
  });

  it.each(['', '  \n\t '])(
    'rejects the empty description %j',
    (description) => {
      expect(() => renderSkill({ ...base, description })).toThrow(
        /description must not be empty/,
      );
    },
  );

  it.each(['name', 'description'])('rejects the reserved field %s', (key) => {
    expect(() => renderSkill({ ...base, frontmatter: { [key]: 'x' } })).toThrow(
      `front matter field "${key}" is reserved`,
    );
  });

  it.each(['1a', '_a', '-a', 'a b', 'a.b', 'a:b', ''])(
    'rejects the field name %j',
    (key) => {
      expect(() => renderSkill({ ...base, frontmatter: { [key]: 1 } })).toThrow(
        /must start with a letter/,
      );
    },
  );

  it.each<[string, unknown]>([
    ['undefined', undefined],
    ['NaN', Number.NaN],
    ['a Date', new Date(0)],
    ['a nested function', { f: () => 1 }],
  ])('rejects a value that is %s', (_label, value) => {
    expect(() =>
      renderSkill({
        ...base,
        frontmatter: { x: value as JsonValue },
      }),
    ).toThrow('front matter field "x" must be JSON');
  });
});
