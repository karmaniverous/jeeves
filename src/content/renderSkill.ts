/**
 * `renderSkill(...)`: build a `SKILL.md` (front matter plus body) from its
 * parts, with consumer-defined front matter. Pure and browser-safe.
 *
 * @remarks
 * Checks `name` and `description` against the Agent Skills limits and only
 * the envelope of further fields; each further value is written on one line
 * as JSON (valid YAML flow style). The result is read back with
 * `validateSkillFrontmatter` (spec 5.4, Decision 106).
 *
 * @module
 */

import { validateSkillFrontmatter } from '../plugin/skillFrontmatter.js';
import { composeMarkdown } from './composeMarkdown.js';
import { isJsonValue, type JsonValue } from './jsonValue.js';

/** Input of {@link renderSkill}. */
export interface RenderSkillInput {
  /** Skill name: lower-case words joined by single hyphens, ≤ 64 chars. */
  name: string;
  /**
   * What the skill is for. Trimmed and each run of whitespace (any Unicode
   * whitespace, NBSP and line separators included) collapsed to one space;
   * then 1 to 1,024 characters.
   */
  description: string;
  /** Skill body (Markdown); normalized with `composeMarkdown`. */
  body: string;
  /**
   * Further front-matter fields the target needs, written after
   * `description` in this order. Names start with a letter and use letters,
   * digits, `_` and `-`; `name` and `description` are reserved. A name
   * YAML would read as a boolean or null (`on`, `Null`) is written quoted.
   * Values are JSON.
   */
  frontmatter?: Readonly<Record<string, JsonValue>>;
}

const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const FIELD = /^[A-Za-z][A-Za-z0-9_-]*$/;
const MAX_NAME = 64;
const MAX_DESCRIPTION = 1024;

/**
 * Plain scalars a YAML parser (1.1 or 1.2) would read as something other
 * than a string: a number (any leading digit), or a boolean or null in any
 * case. Names and field keys that match are written quoted.
 */
const NON_STRING_SCALAR = /^(\d|(null|true|false|yes|no|on|off|y|n)$)/i;

/**
 * A name or key as written in YAML.
 *
 * @param text - The name or key.
 * @returns It plain, or JSON-quoted when YAML would not read it as a string.
 */
const yamlKey = (text: string): string =>
  NON_STRING_SCALAR.test(text) ? JSON.stringify(text) : text;

/** Throw an error naming the field. */
const invalid = (field: string, problem: string): never => {
  throw new Error(`renderSkill: ${field} ${problem}`);
};

/** Check the name; returns it as written in YAML. */
function yamlName(name: string): string {
  if (name.length > MAX_NAME || !NAME.test(name)) {
    invalid(
      'name',
      `must be lower-case letters and digits in hyphen-separated words, at most ${String(MAX_NAME)} characters: ${JSON.stringify(name)}`,
    );
  }
  return yamlKey(name);
}

/** Normalize and check the description. */
function normalizeDescription(description: string): string {
  const text = description.trim().replace(/\s+/g, ' ');
  if (text === '') invalid('description', 'must not be empty');
  if (text.length > MAX_DESCRIPTION) {
    invalid(
      'description',
      `must be at most ${String(MAX_DESCRIPTION)} characters (got ${String(text.length)})`,
    );
  }
  return text;
}

/** Front-matter lines for the further fields. */
function fieldLines(fields: Readonly<Record<string, JsonValue>>): string[] {
  return Object.entries(fields).map(([key, value]) => {
    if (!FIELD.test(key)) {
      invalid(
        `front matter field ${JSON.stringify(key)}`,
        'must start with a letter and use only letters, digits, _ and -',
      );
    }
    if (key === 'name' || key === 'description') {
      invalid(`front matter field "${key}"`, 'is reserved');
    }
    if (!isJsonValue(value)) {
      invalid(
        `front matter field "${key}"`,
        'must be JSON (string, finite number, boolean, null, array or plain object)',
      );
    }
    return `${yamlKey(key)}: ${JSON.stringify(value)}`;
  });
}

/**
 * Render a `SKILL.md`.
 *
 * @param input - Name, description, body and further front matter.
 * @returns `---` front matter `---`, a blank line, then the body.
 * @throws Error naming the field when an input is invalid or the result
 *   doesn't read back as given.
 */
export function renderSkill(input: RenderSkillInput): string {
  const name = yamlName(input.name);
  const description = normalizeDescription(input.description);
  const text = [
    '---',
    `name: ${name}`,
    'description: >-',
    `  ${description}`,
    ...fieldLines(input.frontmatter ?? {}),
    '---',
    '',
    composeMarkdown([input.body]),
  ].join('\n');

  const parsed = validateSkillFrontmatter(text);
  if (parsed.name !== input.name) {
    invalid('name', `reads back as ${JSON.stringify(parsed.name)}`);
  }
  if (parsed.description !== description) {
    invalid('description', 'does not read back as given');
  }
  return text;
}
