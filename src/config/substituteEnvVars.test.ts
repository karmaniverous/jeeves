import { describe, expect, it } from 'vitest';

import { substituteEnvVars } from './substituteEnvVars';

describe('substituteEnvVars', () => {
  it(
    'should leave missing env vars untouched',
    {
      meta: {
        harm: 'access',
        catches: 'A key taken from a variable that is not set becomes empty.',
      },
    },
    () => {
      expect(substituteEnvVars('${DOES_NOT_EXIST}')).toBe('${DOES_NOT_EXIST}');
    },
  );
});
