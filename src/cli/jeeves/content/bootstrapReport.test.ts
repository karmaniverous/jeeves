/**
 * Tests for the bootstrap-file size report (#120).
 */

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { useTempDir } from '../../../test/tempDir.js';
import {
  type BootstrapLimits,
  bootstrapReportLines,
  hasBootstrapProblems,
  measureBootstrapFiles,
  USER_FILE_MAX_CHARS,
} from './bootstrapReport.js';

const limits: BootstrapLimits = {
  perFile: 1_000,
  total: 3_000,
  source: { perFile: 'config', total: 'config' },
};

describe('measureBootstrapFiles', () => {
  const tempDir = useTempDir('jeeves-bootstrap-');

  it(
    'skips absent files, caps USER.md and flags warnings and overruns',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'A file that OpenClaw cuts off is reported as within its limit, so rules at its end are lost.',
      },
    },
    () => {
      const ws = tempDir();
      writeFileSync(join(ws, 'SOUL.md'), 'x'.repeat(950));
      writeFileSync(join(ws, 'MEMORY.md'), 'x'.repeat(1_200));
      writeFileSync(join(ws, 'USER.md'), 'x'.repeat(10));

      const report = measureBootstrapFiles(ws, {
        ...limits,
        perFile: 20_000,
      });
      expect(report.files.map((f) => f.name)).toEqual([
        'SOUL.md',
        'USER.md',
        'MEMORY.md',
      ]);
      expect(report.files[1]?.limit).toBe(USER_FILE_MAX_CHARS);

      const tight = measureBootstrapFiles(ws, limits);
      expect(tight.files.map((f) => f.level)).toEqual(['warn', 'ok', 'over']);
      expect(hasBootstrapProblems(tight)).toBe(true);
      expect(bootstrapReportLines(tight).join('\n')).toMatch(
        /MEMORY\.md: 1200 \/ 1000 .*OVER LIMIT/,
      );
    },
  );
});
