import { afterEach, expect, it, vi } from 'vitest';

vi.mock('./checkNodeVersion.js', () => ({ checkNodeVersion: () => undefined }));
vi.mock('./discoverComponents.js', () => ({
  discoverComponentPackages: () => [],
  registerComponentProxies: () => undefined,
}));

afterEach(() => {
  vi.restoreAllMocks();
  process.exitCode = undefined;
});

it(
  'a command that throws exits non-zero',
  {
    meta: {
      harm: 'silent-failure',
      catches: 'jeeves install, update or uninstall fails and exits with 0.',
    },
  },
  async () => {
    const error = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    // Refused before anything is read or written.
    vi.spyOn(process, 'argv', 'get').mockReturnValue([
      'node',
      'jeeves',
      'install',
      'not-a-jeeves-plugin',
    ]);
    await import('./index.js');
    expect(error).toHaveBeenCalledWith(expect.stringContaining('✖'));
    expect(process.exitCode).toBe(1);
  },
);
