/**
 * Vitest config: the shared preset from `@karmaniverous/repo-tools`, plus
 * `.md` imports as text.
 *
 * @module
 */
import { createVitestConfig } from '@karmaniverous/repo-tools/vitest';

import { markdownPlugin } from './src/build/markdownPlugin.js';

export default createVitestConfig({
  root: import.meta.dirname,
  plugins: [markdownPlugin()],
  // Show a test's console output only when it fails.
  test: { silent: 'passed-only' },
});
