/**
 * `composeMarkdown(parts)`: join Markdown parts into one document. Pure and
 * browser-safe; no front matter or heading interpretation.
 *
 * @remarks
 * CRLF (any run of CRs before an LF) becomes LF. Each part loses its
 * leading and trailing blank lines (lines of only spaces and tabs); a part
 * that is then empty is dropped; nothing else inside a part changes. Parts
 * are joined with exactly one blank line and the result ends with exactly
 * one `\n`. No non-empty part gives `''` (spec 5.3).
 *
 * @module
 */

const BLANK = /^[ \t]*$/;

/**
 * Turn line endings into LF: any run of CRs before an LF becomes one LF; a
 * lone CR elsewhere is kept. Shared with `composeContent`'s part reader.
 *
 * @param text - Text with any line endings.
 * @returns The text with LF line endings.
 */
export function toLf(text: string): string {
  return text.replace(/\r+\n/g, '\n');
}

/**
 * A part without its leading and trailing blank lines.
 *
 * @param part - One part, LF line endings.
 * @returns The trimmed part (`''` when it was all blank).
 */
function trimBlankLines(part: string): string {
  const lines = part.split('\n');
  let start = 0;
  let end = lines.length;
  while (start < end && BLANK.test(lines[start])) start++;
  while (end > start && BLANK.test(lines[end - 1])) end--;
  return lines.slice(start, end).join('\n');
}

/**
 * Join Markdown parts into one document.
 *
 * @param parts - Parts, in order.
 * @returns The parts, each trimmed of blank lines, joined by one blank line
 *   and ending with one newline; `''` when no part has content.
 */
export function composeMarkdown(parts: readonly string[]): string {
  const kept = parts
    .map((part) => trimBlankLines(toLf(part)))
    .filter((part) => part !== '');
  return kept.length === 0 ? '' : `${kept.join('\n\n')}\n`;
}
