import { describe, expect, it } from 'vitest';

import { SOUL_MARKERS } from '../constants/index.js';
import { upsertManagedBlock } from './managedBlock.js';
import { parseManaged } from './parseManaged.js';

const now = new Date('2026-09-25T00:00:00.000Z');
const stamp = { version: '1.0.0', now };

describe('upsertManagedBlock', () => {
  it(
    'replaces an existing (legacy-stamped) block in place',
    {
      meta: {
        harm: 'data-loss',
        catches:
          'Updating the managed block changes or removes what the user wrote around it.',
      },
    },
    () => {
      const existing = [
        'Before',
        '',
        `<!-- ${SOUL_MARKERS.begin} | core:0.5.11 | 2026-01-01T00:00:00Z -->`,
        '',
        '> ⚠️ CLEANUP NEEDED: old flag',
        '',
        'Old body',
        '',
        `<!-- ${SOUL_MARKERS.end} -->`,
        '',
        'After',
      ].join('\n');
      const out = upsertManagedBlock(existing, SOUL_MARKERS, 'New body', stamp);
      const parsed = parseManaged(out, SOUL_MARKERS);
      expect(parsed.beforeContent).toBe('Before');
      expect(parsed.userContent).toBe('After');
      expect(parsed.managedContent).toContain('New body');
      expect(parsed.managedContent).not.toContain('Old body');
      expect(parsed.managedContent).not.toContain('CLEANUP');
      expect(parsed.versionStamp?.version).toBe('1.0.0');
    },
  );

  it(
    'strips an orphaned BEGIN marker before inserting',
    {
      meta: {
        harm: 'data-loss',
        catches:
          'A leftover start marker makes the next update delete everything the user wrote below it.',
      },
    },
    () => {
      const orphan = `User\n<!-- ${SOUL_MARKERS.begin} | core:0.1.0 | 2026-01-01T00:00:00Z -->\nMore`;
      const out = upsertManagedBlock(orphan, SOUL_MARKERS, 'Body', stamp);
      const begins = out
        .split('\n')
        .filter((l) => l.includes(SOUL_MARKERS.begin));
      expect(begins).toHaveLength(1);
      expect(parseManaged(out, SOUL_MARKERS).beforeContent).toBe(
        'User\n\nMore',
      );
    },
  );
});
