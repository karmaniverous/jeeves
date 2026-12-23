/**
 * Pure text steps `composeContent` applies to a part file: normalize line
 * endings and BOM, strip YAML front matter, select one section by heading
 * (ATX headings only, fenced code ignored). No I/O.
 *
 * @module
 */

import { toLf } from '../content/composeMarkdown.js';

/** A YAML front matter delimiter line. */
const DELIMITER = /^---[ \t]*$/;
/** An ATX heading: level from the `#`s, then optional text. */
const ATX = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?[ \t]*$/;
/** A closing `#` sequence, preceded by whitespace (or alone). */
const CLOSING = /(?:^|[ \t]+)#+[ \t]*$/;
/** A fence opening or closing line: up to 3 spaces, then 3+ backticks or tildes. */
const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;

/**
 * Remove a leading BOM and turn line endings into LF (any run of CRs
 * before an LF becomes one LF, as `composeMarkdown` does).
 *
 * @param text - File text.
 * @returns The normalized text.
 */
export function normalizeText(text: string): string {
  return toLf(text.replace(/^\uFEFF/, ''));
}

/**
 * Remove a YAML front matter block: `---` on the first line, up to the next
 * `---` line. Text without a closed block is returned unchanged.
 *
 * @param text - Normalized text (LF).
 * @returns The text after the block.
 */
export function stripFrontMatter(text: string): string {
  const lines = text.split('\n');
  if (!DELIMITER.test(lines[0])) return text;
  const end = lines.findIndex((line, i) => i > 0 && DELIMITER.test(line));
  return end < 0 ? text : lines.slice(end + 1).join('\n');
}

/** A heading's level and text, or `undefined` for any other line. */
function parseHeading(
  line: string,
): { level: number; text: string } | undefined {
  const match = ATX.exec(line);
  if (!match) return undefined;
  return {
    level: match[1].length,
    text: ((match[2] as string | undefined) ?? '').replace(CLOSING, '').trim(),
  };
}

/**
 * Each line's heading (`undefined` for non-headings and lines inside fenced
 * code blocks).
 *
 * @param lines - Normalized lines.
 * @returns One entry per line.
 */
function headings(
  lines: readonly string[],
): ({ level: number; text: string } | undefined)[] {
  let fence: { char: string; length: number } | undefined;
  return lines.map((line) => {
    const match = FENCE.exec(line);
    if (fence) {
      if (
        match?.[1][0] === fence.char &&
        match[1].length >= fence.length &&
        match[2].trim() === ''
      )
        fence = undefined;
      return undefined;
    }
    // A backtick fence's info string may not contain a backtick.
    if (match && !(match[1].startsWith('`') && match[2].includes('`'))) {
      fence = { char: match[1][0], length: match[1].length };
      return undefined;
    }
    return parseHeading(line);
  });
}

/**
 * One section: the first heading whose text is exactly `heading` (after
 * removing the `#`s, any closing `#`s and surrounding whitespace), up to the
 * next heading of the same or a higher level.
 *
 * @param text - Normalized text (LF).
 * @param heading - The heading text, compared exactly and case-sensitively.
 * @returns The section, or `undefined` when no heading matches.
 */
export function selectHeading(
  text: string,
  heading: string,
): string | undefined {
  const lines = text.split('\n');
  const found = headings(lines);
  const start = found.findIndex((h) => h?.text === heading);
  if (start < 0) return undefined;
  const { level } = found[start]!;
  const next = found.findIndex((h, i) => i > start && h && h.level <= level);
  return lines.slice(start, next < 0 ? undefined : next).join('\n');
}
