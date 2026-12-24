/**
 * Regression guard for the release pipeline's version inlining (#110).
 *
 * @remarks
 * `CORE_VERSION` is inlined from `package.json` at build time. release-it
 * bumps `package.json` between `after:init` and `after:bump`, so the
 * release build must run in `after:bump` (before `npm publish`). The build
 * that `verify` makes in `after:init` carries the previous version, and
 * publishing it would ship a dist stamped with that.
 */

import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import releaseConfig from '../../.release-it.js';

const { hooks, npm } = z
  .object({
    hooks: z.record(z.string(), z.array(z.string())),
    npm: z.object({ publish: z.boolean() }),
  })
  .parse(await releaseConfig);

describe('release-it config', () => {
  it('publishes to npm', () => {
    expect(npm.publish).toBe(true);
  });

  it('builds after the version bump so dist inlines the published version', () => {
    // The shared preset chooses npm's flags, so any are accepted.
    expect(hooks['after:bump']).toContainEqual(
      expect.stringMatching(/^npm run (?:--\S+ )*build$/),
    );
  });
});
