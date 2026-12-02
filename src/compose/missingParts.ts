/**
 * Missing-part handling for `composeContent`: each part's `onMissing` in
 * its context, and the log when a part goes missing and when it returns
 * (once per change, not per read).
 *
 * @module
 */

import type { ContentSource } from '../content/sources.js';
import type { Missing } from './locate.js';
import type { ContentLogger } from './types.js';

/** Part key to whether it was missing at its last evaluation. */
const lastMissing = new Map<string, boolean>();

/** Forget every part's state (tests). */
export function clearMissingState(): void {
  lastMissing.clear();
}

/**
 * A part's description for messages.
 *
 * @param source - The part.
 * @returns E.g. `@scope/pkg "skills/x/SKILL.md"` or `file content/a.md`.
 */
export function describePart(source: ContentSource): string {
  const where =
    source.kind === 'file'
      ? `file ${source.path}`
      : `${source.package} "${source.ref}"`;
  return source.select ? `${where} # ${source.select.heading}` : where;
}

/** How one evaluation treats one part. */
export interface PartContext {
  source: ContentSource;
  context: 'runtime' | 'build';
  /** Identifies the part across evaluations. */
  key: string;
  logger: ContentLogger;
}

/**
 * Record that a part was found; logs its return when it was missing.
 *
 * @param part - The part.
 */
export function partFound(part: PartContext): void {
  if (lastMissing.get(part.key) === true) {
    const fallback = part.source.onMissing === 'fallback';
    part.logger[fallback ? 'info' : 'warn'](
      `jeeves content: ${describePart(part.source)} is back`,
    );
  }
  lastMissing.set(part.key, false);
}

/**
 * Text for a missing part: `''` (omit) or the fallback, logged once when it
 * goes missing; or an error. At `build`, only a fallback avoids the error.
 *
 * @param part - The part.
 * @param why - Why it is missing.
 * @returns The text to use in its place.
 * @throws Error when the part says `'throw'`, or at `build` without a fallback.
 */
export function partMissing(part: PartContext, why: Missing): string {
  const { source, context, logger } = part;
  const mode = source.onMissing ?? 'omit';
  const message = `jeeves content: ${describePart(source)} is missing: ${why.missing}`;
  if (mode === 'throw' || (context === 'build' && mode === 'omit'))
    throw new Error(message);
  if (lastMissing.get(part.key) !== true) {
    lastMissing.set(part.key, true);
    if (mode === 'fallback')
      logger[why.fault ? 'warn' : 'info'](`${message}; using its fallback`);
    else logger.warn(`${message}; left out`);
  }
  // The schema requires `fallback` with `onMissing: 'fallback'`.
  return mode === 'fallback' ? source.fallback! : '';
}
