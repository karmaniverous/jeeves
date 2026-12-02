/**
 * `@karmaniverous/jeeves/content`: browser-safe tools for assembling
 * Markdown content from parts (`composeMarkdown`, `renderSkill`) and the
 * platform content parts (`platformContent`). Pure; no Node built-ins.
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
