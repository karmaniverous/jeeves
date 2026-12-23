/**
 * Front matter stripping and heading selection, table-driven.
 *
 * @module
 */

import { describe, expect, it } from 'vitest';

import {
  normalizeText,
  selectHeading,
  stripFrontMatter,
} from './markdownText.js';

describe('normalizeText', () => {
  it('removes a leading BOM and turns CR runs before LF into LF', () => {
    expect(normalizeText('\uFEFFa\r\nb\r\r\nc\rd\uFEFF')).toBe(
      'a\nb\nc\rd\uFEFF',
    );
  });
});

describe('stripFrontMatter', () => {
  it.each([
    ['a block', '---\na: 1\n---\nBody\n', 'Body\n'],
    ['delimiters with trailing spaces', '--- \na: 1\n---\t\nBody', 'Body'],
    ['an empty block', '---\n---\nBody', 'Body'],
    ['only front matter', '---\na: 1\n---', ''],
    ['no closing delimiter', '---\na: 1\nBody', '---\na: 1\nBody'],
    [
      'a rule later in the file',
      'Body\n---\nMore\n---\n',
      'Body\n---\nMore\n---\n',
    ],
    ['four dashes', '----\na\n---\nB', '----\na\n---\nB'],
    ['no block', '# Title\n', '# Title\n'],
  ])('%s', (_, text, expected) => {
    expect(stripFrontMatter(text)).toBe(expected);
  });
});

const DOC = [
  'Preamble',
  '# One',
  'one',
  '## Two ##',
  'two',
  '~~~',
  '# Fenced tilde',
  '~~~',
  '````md',
  '## Fenced backtick',
  '```',
  '# still fenced',
  '````',
  '### Three',
  'three',
  '    # indented four: not a heading',
  '#NoSpace',
  '##   Spaced   #  ',
  'spaced',
  '#',
  'empty heading',
  '# Two',
  'second two at level 1',
].join('\n');

describe('selectHeading', () => {
  it.each([
    ['One', 1, 19],
    ['Two', 3, 17],
    ['Three', 13, 17],
    ['Spaced', 17, 19],
    ['', 19, 21],
  ])(
    '"%s" runs to the next heading of the same or a higher level',
    (heading, from, to) => {
      expect(selectHeading(DOC, heading)).toBe(
        DOC.split('\n').slice(from, to).join('\n'),
      );
    },
  );

  it.each([
    'Fenced tilde',
    'Fenced backtick',
    'still fenced',
    'indented four: not a heading',
    'NoSpace',
    'two',
    'one ',
    'ONE',
  ])('"%s" is not a heading', (heading) => {
    expect(selectHeading(DOC, heading)).toBeUndefined();
  });

  it('the last section runs to the end; the first match wins', () => {
    expect(selectHeading('# A\n1\n# A\n2', 'A')).toBe('# A\n1');
    expect(selectHeading('# A\n## B\nb', 'B')).toBe('## B\nb');
  });

  it('a backtick line with a backtick in its info string opens no fence', () => {
    expect(selectHeading('``` a`b\n# H\nh', 'H')).toBe('# H\nh');
  });

  it('an unclosed fence hides every later heading', () => {
    expect(selectHeading('```\n# H\n', 'H')).toBeUndefined();
  });

  it('lets a tilde fence have a backtick in its info string', () => {
    expect(selectHeading('~~~ a`b\n# H\n~~~\n# H\nh', 'H')).toBe('# H\nh');
  });

  it('a shorter or different fence does not close it', () => {
    expect(selectHeading('````\n```\n~~~~\n# H\n````\n# H\nh', 'H')).toBe(
      '# H\nh',
    );
  });

  it('a closing fence with trailing text does not close it', () => {
    expect(selectHeading('```\n``` x\n# H\n```\n# H\nh', 'H')).toBe('# H\nh');
  });
});
