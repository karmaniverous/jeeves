/**
 * knip config: the shared preset from `@karmaniverous/repo-tools`, plus this
 * package's entry points and scripts.
 *
 * @module
 */
import { createKnipConfig } from '@karmaniverous/repo-tools/knip';

export default createKnipConfig({
  root: import.meta.dirname,
  overrides: {
    '.': {
      entry: ['src/**/index.ts'],
      // Installed on the machine: NSSM runs Windows services, PlantUML
      // renders the diagrams.
      ignoreBinaries: ['nssm', 'plantuml'],
      project: ['scripts/**/*.ts'],
    },
  },
});
