/**
 * `@karmaniverous/jeeves/content`: browser-safe tools for assembling
 * Markdown content from parts (`composeMarkdown`, `renderSkill`), the
 * platform content parts (`platformContent`) and content recipes with their
 * source descriptions (`fileSource`, `packageSource`), which the root's
 * Node-only `composeContent` evaluates. Pure; no Node built-ins.
 *
 * @packageDocumentation
 */

export { composeMarkdown } from './composeMarkdown.js';
export type { JsonValue } from './jsonValue.js';
export {
  platformContent,
  type PlatformContentName,
} from './platformContent.js';
export { renderSkill, type RenderSkillInput } from './renderSkill.js';
export {
  type ContentPart,
  type ContentRecipe,
  type FileSource,
  fileSource,
  type PackageSource,
  packageSource,
} from './sources.js';
