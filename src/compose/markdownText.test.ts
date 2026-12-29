/**
 * Front matter stripping and heading selection, table-driven.
 *
 * @module
 */

import { describe, expect, it } from 'vitest';

import { selectHeading } from './markdownText.js';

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
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'A section taken from a guide is cut off early, or takes in the next one, and nothing says so.',
      },
    },
    (heading, from, to) => {
      expect(selectHeading(DOC, heading)).toBe(
        DOC.split('\n').slice(from, to).join('\n'),
      );
    },
  );
});
