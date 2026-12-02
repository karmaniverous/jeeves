import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { platformContent } from './platformContent.js';

const root = join(import.meta.dirname, '..', '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
  jeeves?: { content?: Record<string, string> };
  files?: string[];
};
const map = pkg.jeeves?.content ?? {};

describe('platformContent', () => {
  it('names exactly the parts in the package content map', () => {
    expect(Object.keys(platformContent).sort()).toEqual(
      Object.keys(map).sort(),
    );
  });

  it('is frozen', () => {
    expect(Object.isFrozen(platformContent)).toBe(true);
  });

  it.each(Object.entries(platformContent))(
    '%s equals its shipped .md file, non-empty, ending with one newline',
    (name, text) => {
      const path = map[name];
      expect(path).toMatch(/^content\/platform\/[a-z0-9-]+\.md$/);
      expect(text).toBe(readFileSync(join(root, path), 'utf8'));
      expect(text.trim()).not.toBe('');
      expect(text).toMatch(/[^\n]\n$/);
      expect(text).not.toContain('\r');
    },
  );

  it('ships content/platform but not the CLI blocks', () => {
    expect(pkg.files).toContain('content/platform');
    expect(pkg.files).not.toContain('content');
  });
});
