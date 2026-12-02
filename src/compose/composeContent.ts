/**
 * `composeContent(recipe, options)`: evaluate a content recipe in a
 * `runtime` or `build` context and return `composeMarkdown` of its parts.
 * Node-only: reads installed packages and files, may run `npm root -g`.
 *
 * @remarks
 * Runtime (services, prompt context): a package part is looked up under the
 * global npm root first, then from `from`; reads are freshness-checked and
 * cached; a missing part follows its `onMissing` and never fails unless it
 * says `'throw'`. Build (plugin files): packages only from `from`, no cache,
 * and a missing part fails unless it has a fallback (spec 5.5, Decision 113).
 *
 * @module
 */

import { isAbsolute, resolve } from 'node:path';

import { composeMarkdown } from '../content/composeMarkdown.js';
import {
  contentPartSchema,
  type ContentRecipe,
  type ContentSource,
  type PackageSource,
} from '../content/sources.js';
import {
  createGlobalRoots,
  type GlobalRootDeps,
  type GlobalRoots,
} from './globalRoots.js';
import {
  fromPath,
  type Missing,
  packageFrom,
  packageIn,
  packageRootOf,
  partFile,
} from './locate.js';
import { clearMissingState, partFound, partMissing } from './missingParts.js';
import { clearPartCache, readPart } from './readPart.js';
import {
  type ComposeContentOptions,
  composeContentOptionsSchema,
  type ContentLogger,
} from './types.js';

/** Default logger: the console. */
const consoleLogger: ContentLogger = {
  info: (message) => {
    console.info(message);
  },
  warn: (message) => {
    console.warn(message);
  },
};

let globalRoots: GlobalRoots = createGlobalRoots();

/**
 * Forget the process's global roots, cached files and part states (tests).
 *
 * @param deps - Environment for the new global root resolver.
 */
export function resetComposeContent(deps?: GlobalRootDeps): void {
  globalRoots = createGlobalRoots(deps);
  clearPartCache();
  clearMissingState();
}

/** One evaluation's settings. */
interface Evaluation {
  context: 'runtime' | 'build';
  from: string;
  globalRoot?: string;
  logger: ContentLogger;
}

/** A package's folder, by the part's scope or the context's lookup. */
async function findPackage(
  source: PackageSource,
  ev: Evaluation,
): Promise<string | undefined> {
  const scope =
    source.scope ?? (ev.context === 'runtime' ? undefined : 'local');
  if (scope !== 'local') {
    const root = await globalRoots.find(
      ev.globalRoot,
      ev.logger,
      (candidate) => packageIn(source.package, candidate.dir) !== undefined,
    );
    if (root) return packageIn(source.package, root.dir);
    if (scope === 'global') return undefined;
  }
  return packageFrom(source.package, ev.from);
}

/** A source part's text, or why it is missing. */
async function readSource(
  source: ContentSource,
  ev: Evaluation,
): Promise<string | Missing> {
  const heading = source.select?.heading;
  const cached = ev.context === 'runtime';
  if (source.kind === 'file') {
    const file = isAbsolute(source.path)
      ? source.path
      : resolve(packageRootOf(ev.from), source.path);
    return readPart({ file, heading, cached });
  }
  const dir = await findPackage(source, ev);
  if (dir === undefined)
    return { missing: `${source.package} is not installed` };
  const file = partFile(dir, source.ref);
  return typeof file === 'string'
    ? readPart({ file, within: dir, heading, cached })
    : file;
}

/**
 * Evaluate a content recipe.
 *
 * @param recipe - The parts, in order: strings (static) and source
 *   descriptions from `fileSource` and `packageSource`.
 * @param options - Context, the evaluating package's location, an optional
 *   global root and logger.
 * @returns `composeMarkdown` of the parts' texts; a recipe of strings gives
 *   exactly `composeMarkdown`'s result in either context.
 * @throws TypeError for invalid options or parts; Error for a missing part
 *   that says `'throw'`, or at `build` one without a fallback.
 */
export async function composeContent(
  recipe: ContentRecipe,
  options: ComposeContentOptions,
): Promise<string> {
  const parsed = composeContentOptionsSchema.safeParse(options);
  if (!parsed.success)
    throw new TypeError(
      `composeContent: ${parsed.error.issues[0].path.join('.') || 'options'}: ${parsed.error.issues[0].message}`,
    );
  const ev: Evaluation = {
    context: parsed.data.context,
    from: fromPath(parsed.data.from),
    globalRoot: parsed.data.globalRoot,
    logger: parsed.data.logger ?? consoleLogger,
  };
  const parts = recipe.map((part, index) => {
    const checked = contentPartSchema.safeParse(part);
    if (!checked.success)
      throw new TypeError(
        `composeContent: part ${String(index)}: ${checked.error.issues[0].message}`,
      );
    return checked.data;
  });
  const texts: string[] = [];
  for (const part of parts) {
    if (typeof part === 'string') {
      texts.push(part);
      continue;
    }
    const state = {
      source: part,
      context: ev.context,
      key: [ev.context, ev.from, JSON.stringify(part)].join('\0'),
      logger: ev.logger,
    };
    const text = await readSource(part, ev);
    if (typeof text === 'string') {
      partFound(state);
      texts.push(text);
    } else texts.push(partMissing(state, text));
  }
  return composeMarkdown(texts);
}
