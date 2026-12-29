import { afterEach, describe, expect, it, vi } from 'vitest';

import { resetInit } from '../../init.js';
import { initFromOptions } from './cliDefaults.js';

describe('initFromOptions', () => {
  afterEach(() => {
    resetInit();
    vi.restoreAllMocks();
  });

  it(
    'should reject a Windows drive-letter configRoot before resolve() on non-Windows',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'On Linux a Windows path becomes a new folder below the current one, and the command works on an empty config.',
      },
    },
    () => {
      vi.spyOn(process, 'platform', 'get').mockReturnValue('linux');

      // On Linux, resolve('j:/config') → '/cwd/j:/config' which masks the
      // drive-letter pattern. The pre-resolution check in initFromOptions must
      // catch it before resolve() runs.
      expect(() => {
        initFromOptions({ configRoot: 'j:/config' });
      }).toThrow(/Windows.*drive.letter/i);
    },
  );
});
