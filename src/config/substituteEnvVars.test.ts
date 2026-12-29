import { afterEach, describe, expect, it, vi } from 'vitest';

import { substituteEnvVars } from './substituteEnvVars';

describe('substituteEnvVars', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it(
    'fills in variables at any depth',
    {
      meta: {
        harm: 'access',
        catches:
          'A key given as ${NAME} stays that text, which anyone who knows the config format can guess.',
      },
    },
    () => {
      vi.stubEnv('JEEVES_TEST_KEY', 'secret');
      expect(
        substituteEnvVars({ keys: [{ key: '${JEEVES_TEST_KEY}' }], port: 1 }),
      ).toEqual({ keys: [{ key: 'secret' }], port: 1 });
    },
  );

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
