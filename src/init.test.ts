import { afterEach, describe, expect, it, vi } from 'vitest';

import { init, resetInit } from './init';

describe('init', () => {
  afterEach(() => {
    resetInit();
  });

  describe('Windows drive-letter path rejection', () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it(
      'should throw for a Windows drive-letter configRoot on non-Windows',
      {
        meta: {
          harm: 'silent-failure',
          catches:
            'On Linux a Windows path becomes a new folder below the current one, and the service starts with an empty config.',
        },
      },
      () => {
        vi.spyOn(process, 'platform', 'get').mockReturnValue('linux');

        expect(() => {
          init({ workspacePath: '/opt/workspace', configRoot: 'j:/config' });
        }).toThrow(/Windows.*drive.letter/i);
      },
    );
  });
});
