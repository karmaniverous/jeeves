import { defineConfig } from 'vitest/config';

import { markdownPlugin } from './src/build/markdownPlugin.js';

export default defineConfig({
  plugins: [markdownPlugin()],
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts', '*.test.ts'],
    exclude: ['node_modules', '.rollup.cache'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
    },
  },
});
