/**
 * Missing-part handling, table-driven: each `onMissing` mode in each
 * context, the once-per-change logs and their levels, and part names in
 * messages.
 *
 * @module
 */

import { beforeEach, describe, expect, it } from 'vitest';

import { fileSource, packageSource } from '../content/sources.js';
import {
  clearMissingState,
  describePart,
  partFound,
  partMissing,
} from './missingParts.js';
import { recordingLogger } from './testFixtures.js';

let logger: ReturnType<typeof recordingLogger>;
beforeEach(() => {
  clearMissingState();
  logger = recordingLogger();
});

const omit = packageSource('p', 'x');
const fallback = packageSource('p', 'x', {
  onMissing: 'fallback',
  fallback: 'F',
});
const throws = packageSource('p', 'x', { onMissing: 'throw' });
const part = (
  source: typeof omit,
  context: 'runtime' | 'build' = 'runtime',
) => ({
  source,
  context,
  key: 'k',
  logger,
});

describe('describePart', () => {
  it.each([
    [fileSource('a.md'), 'file a.md'],
    [packageSource('p', 'x'), 'p "x"'],
    [packageSource('p', 'x', { select: { heading: 'H' } }), 'p "x" # H'],
  ])('%j', (source, expected) => {
    expect(describePart(source)).toBe(expected);
  });
});

describe('partMissing', () => {
  it.each([
    ['omit', 'runtime', omit, ''],
    ['fallback', 'runtime', fallback, 'F'],
    ['fallback', 'build', fallback, 'F'],
  ] as const)('%s at %s gives its text', (_, context, source, text) => {
    expect(partMissing(part(source, context), { missing: 'gone' })).toBe(text);
  });

  it.each([
    ['throw at runtime', throws, 'runtime'],
    ['throw at build', throws, 'build'],
    ['omit at build', omit, 'build'],
  ] as const)('%s throws', (_, source, context) => {
    expect(() =>
      partMissing(part(source, context), { missing: 'gone' }),
    ).toThrow('jeeves content: p "x" is missing: gone');
    expect([...logger.infos, ...logger.warns]).toEqual([]);
  });

  it('logs once per change: omit warns when it goes and when it returns', () => {
    partMissing(part(omit), { missing: 'gone' });
    partMissing(part(omit), { missing: 'gone' });
    partFound(part(omit));
    partFound(part(omit));
    partMissing(part(omit), { missing: 'gone' });
    expect(logger.warns).toEqual([
      'jeeves content: p "x" is missing: gone; left out',
      'jeeves content: p "x" is back',
      'jeeves content: p "x" is missing: gone; left out',
    ]);
    expect(logger.infos).toEqual([]);
  });

  it('a fallback logs at info, unless the cause is a fault', () => {
    partMissing(part(fallback), { missing: 'gone' });
    partFound(part(fallback));
    expect(logger.infos).toEqual([
      'jeeves content: p "x" is missing: gone; using its fallback',
      'jeeves content: p "x" is back',
    ]);
    partMissing(part(fallback), { missing: 'rejected', fault: true });
    expect(logger.warns).toEqual([
      'jeeves content: p "x" is missing: rejected; using its fallback',
    ]);
  });

  it('a part found first logs nothing', () => {
    partFound(part(omit));
    expect([...logger.infos, ...logger.warns]).toEqual([]);
  });
});
