import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { init, resetInit } from '../init';
import { fakeExec } from '../test/fakeExec';
import { makeTestDescriptor } from '../test/makeTestDescriptor';
import { useTempDir } from '../test/tempDir';
import { createLinuxManager } from './linuxManager';

const UNIT = 'jeeves-watcher.service';
const SHOW = `systemctl show ${UNIT} --property=LoadState --value`;
const BUS = 'systemctl --user show-environment';
const USER_ENV = { USER: 'jeeves', XDG_RUNTIME_DIR: '/run/user/999' };

describe('createLinuxManager', () => {
  const tempDir = useTempDir('jeeves-linux-sm-');
  let unitDir: string;

  beforeEach(() => {
    const dir = tempDir();
    unitDir = join(dir, 'systemd-user');
    mkdirSync(join(dir, 'config', 'jeeves-watcher'), { recursive: true });
    init({
      workspacePath: join(dir, 'workspace'),
      configRoot: join(dir, 'config'),
    });
  });

  afterEach(() => {
    resetInit();
  });

  function manager(
    script: Record<string, string | Error>,
    env: NodeJS.ProcessEnv = USER_ENV,
  ) {
    const fake = fakeExec(script);
    const svc = createLinuxManager(
      makeTestDescriptor(),
      { exec: fake.exec, env },
      unitDir,
    );
    return { svc, calls: fake.calls };
  }

  describe('with an existing system unit', () => {
    it(
      'install is a no-op reporting the system unit',
      {
        meta: {
          harm: 'unwanted-run',
          catches:
            'install adds a second unit beside the one of the system, so the service runs twice.',
        },
      },
      () => {
        const { svc, calls } = manager(
          { [SHOW]: 'loaded' },
          { USER: 'jeeves' },
        );
        const result = svc.install();
        expect(result.existing).toBe(true);
        expect(result.message).toContain(`system unit ${UNIT}`);
        expect(calls).toEqual([SHOW]);
        expect(existsSync(join(unitDir, UNIT))).toBe(false);
      },
    );

    it(
      'uninstall refuses to touch the system unit',
      {
        meta: {
          harm: 'outage',
          catches:
            "uninstall stops the service that the system's administrator set up.",
        },
      },
      () => {
        const { svc, calls } = manager({ [SHOW]: 'loaded' });
        expect(() => {
          svc.uninstall();
        }).toThrow(/core will not remove it/);
        expect(calls).toEqual([SHOW]);
      },
    );
  });

  describe('with a user bus (plain user unit)', () => {
    it(
      'install writes and enables a user unit',
      {
        meta: {
          harm: 'outage',
          catches:
            'The service is started but not enabled, so it is gone after the next restart of the host.',
        },
      },
      () => {
        const { svc, calls } = manager({
          [SHOW]: 'not-found',
          [BUS]: '',
          'systemctl --user daemon-reload': '',
          [`systemctl --user enable ${UNIT}`]: '',
        });
        expect(svc.install()).toEqual({
          existing: false,
          message: 'Service "jeeves-watcher" installed.',
        });
        expect(calls).toEqual([
          SHOW,
          BUS,
          'systemctl --user daemon-reload',
          `systemctl --user enable ${UNIT}`,
        ]);
        const unit = readFileSync(join(unitDir, UNIT), 'utf-8');
        expect(unit).toContain('WantedBy=default.target');
        expect(unit).toContain('ExecStart=');
      },
    );
  });
});
