import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import pkg from '../../../package.json' with { type: 'json' };
import { checkNodeVersion } from './checkNodeVersion.js';

const original = process.versions.node;

/** Make `process.versions.node` report a version. */
const runOn = (version: string): void => {
  Object.defineProperty(process.versions, 'node', {
    value: version,
    writable: true,
    configurable: true,
  });
};

describe('checkNodeVersion', () => {
  const exit = vi.spyOn(process, 'exit');
  const error = vi.spyOn(console, 'error');

  beforeEach(() => {
    exit.mockReset().mockImplementation(() => undefined as never);
    error.mockReset().mockReturnValue(undefined);
  });

  afterEach(() => {
    runOn(original);
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it.each(['24.22.2', '24.23.0', '26.0.0'])('accepts %s', (version) => {
    runOn(version);
    checkNodeVersion();
    expect(exit).not.toHaveBeenCalled();
  });

  it.each(['22.99.0', '24.22.1'])(
    'exits with code 1 on %s, naming the minimum in engines.node',
    (version) => {
      runOn(version);
      checkNodeVersion();
      expect(exit).toHaveBeenCalledWith(1);
      expect(error).toHaveBeenCalledWith(
        `Error: jeeves requires Node.js ${pkg.engines.node.replace('>=', '>= ')}. Current: ${version}`,
      );
    },
  );
});
