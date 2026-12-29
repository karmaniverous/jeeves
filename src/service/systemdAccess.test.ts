import { describe, expect, it } from 'vitest';

import { execFailure, fakeExec } from '../test/fakeExec';
import { runSystemVerb, type SystemdDeps } from './systemdAccess';

const UNIT = 'jeeves-watcher.service';

function deps(
  script: Record<string, string | Error>,
  env: NodeJS.ProcessEnv = { USER: 'jeeves', XDG_RUNTIME_DIR: '/run/user/999' },
): SystemdDeps & { calls: string[] } {
  const { exec, calls } = fakeExec(script);
  return { exec, env, calls };
}

describe('runSystemVerb', () => {
  it(
    'passes other failures through with the command',
    {
      meta: {
        harm: 'silent-failure',
        catches: 'A failed systemctl restart counts as done.',
      },
    },
    () => {
      const d = deps({
        [`systemctl start ${UNIT}`]: execFailure(
          'Job for jeeves-watcher.service failed.',
        ),
      });
      expect(() => {
        runSystemVerb('start', UNIT, d);
      }).toThrow(
        `"systemctl start ${UNIT}" failed: Job for jeeves-watcher.service failed.`,
      );
    },
  );
});
