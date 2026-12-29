import { describe, expect, it } from 'vitest';

import {
  allAppliedLive,
  emptyApplyReport,
  recordChange,
} from './applyReport.js';

describe('applyReport', () => {
  it.each([
    ['output without a live-apply line', 'Installed plugin: x'],
    ['an unknown outcome', undefined],
  ])(
    'needs a restart after %s',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'A change that waits for a restart is reported as live, so the old plugin keeps running.',
      },
    },
    (_label, output) => {
      const report = emptyApplyReport();
      recordChange(report, 'Applied in Gateway generation 4.');
      recordChange(report, output);
      expect(report.live).toBe(1);
      expect(allAppliedLive(report)).toBe(false);
    },
  );
});
