/**
 * Content recipes and source descriptions: `fileSource`, `packageSource`,
 * `ContentRecipe`, `ContentPart`. Plain data, validated by Zod; no I/O, so
 * browser-safe. `composeContent` (root, Node-only) evaluates them.
 *
 * @remarks
 * A recipe is an ordered list of parts, defined once in the layer that owns
 * the delivered document. A part is a string (static: a bundled `.md` or a
 * literal) or a source description read when the recipe is evaluated, at
 * `runtime` or at `build` (spec 5.5, Decisions 111, 113).
 *
 * @module
 */

import { z } from 'zod';

/** npm package name: optional scope, lower-case, no path segments. */
const PACKAGE_NAME = /^(?:@[a-z0-9~-][a-z0-9._~-]*\/)?[a-z0-9~-][a-z0-9._~-]*$/;

/** Section selection and missing-part behaviour, shared by every source. */
const sourceOptionsSchema = z
  .object({
    /** Take one section of the file instead of all of it. */
    select: z
      .object({
        /**
         * The heading's text (without `#`s, closing `#`s or surrounding
         * whitespace), compared exactly; the section runs to the next
         * heading of the same or a higher level.
         */
        heading: z.string().min(1),
      })
      .strict()
      .optional(),
    /**
     * What a missing part does: `'omit'` (default; left out), `'fallback'`
     * (use `fallback`) or `'throw'`. At `build`, `'omit'` throws too.
     */
    onMissing: z.enum(['omit', 'fallback', 'throw']).optional(),
    /** Static text for a missing part; required with `onMissing: 'fallback'`, and only then. */
    fallback: z.string().optional(),
  })
  .strict();

/** {@link sourceOptionsSchema} plus a package part's lookup scope. */
const packageSourceOptionsSchema = sourceOptionsSchema.extend({
  /**
   * Override the context's lookup for this part: `'global'` (global npm
   * roots only) or `'local'` (from the evaluating package only).
   */
  scope: z.enum(['global', 'local']).optional(),
});

/** `fallback` is given exactly when `onMissing` is `'fallback'`. */
function checkFallback(
  value: { onMissing?: string; fallback?: string },
  ctx: z.RefinementCtx,
): void {
  if ((value.onMissing === 'fallback') !== (value.fallback !== undefined))
    ctx.addIssue({
      code: 'custom',
      path: ['fallback'],
      message: "fallback is required with onMissing 'fallback', and only then",
    });
}

/** A part read from a file. */
const fileSourceSchema = sourceOptionsSchema
  .extend({
    /** Source kind. */
    kind: z.literal('file'),
    /** The file: absolute, or relative to the root of the package `from` lies in. */
    path: z.string().min(1),
  })
  .superRefine(checkFallback);

/** A part read from an installed package. */
const packageSourceSchema = packageSourceOptionsSchema
  .extend({
    /** Source kind. */
    kind: z.literal('package'),
    /** The package's npm name. */
    package: z.string().regex(PACKAGE_NAME, 'not an npm package name'),
    /** A `jeeves.content` part name, or a path inside the package (contains `/` or ends in `.md`). */
    ref: z.string().min(1),
  })
  .superRefine(checkFallback);

/** A source part (internal schema; `composeContent` validates recipes with it). */
export const contentSourceSchema = z.discriminatedUnion('kind', [
  fileSourceSchema,
  packageSourceSchema,
]);

/** A recipe part: static text, or a source description (internal schema). */
export const contentPartSchema = z.union([z.string(), contentSourceSchema]);

/**
 * A part read from a file when the recipe is evaluated. Made by
 * {@link fileSource}.
 *
 * @interface
 */
export type FileSource = z.infer<typeof fileSourceSchema>;

/**
 * A part read from an installed package when the recipe is evaluated. Made
 * by {@link packageSource}.
 *
 * @interface
 */
export type PackageSource = z.infer<typeof packageSourceSchema>;

/** A source description (internal: the union the evaluator handles). */
export type ContentSource = FileSource | PackageSource;

/** One part of a recipe: static Markdown, or a source description. */
export type ContentPart = string | FileSource | PackageSource;

/** An ordered list of parts making one delivered document. */
export type ContentRecipe = readonly ContentPart[];

/**
 * Validate a source description and freeze it.
 *
 * @param source - The description.
 * @returns The same description, frozen.
 * @throws TypeError naming the invalid field.
 */
function makeSource<T extends ContentSource>(source: T): T {
  const parsed = contentSourceSchema.safeParse(source);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new TypeError(
      `${source.kind}Source: ${issue.path.join('.') || 'input'}: ${issue.message}`,
    );
  }
  const { select } = parsed.data;
  return Object.freeze({
    ...parsed.data,
    ...(select && { select: Object.freeze({ ...select }) }),
  }) as T;
}

/**
 * Describe a part read from a file.
 *
 * @param path - The file: absolute, or relative to the root of the package
 *   `composeContent`'s `from` lies in.
 * @param options - Section, missing-part behaviour.
 * @returns A frozen description; does no I/O.
 * @throws TypeError when an argument is invalid.
 */
export function fileSource(
  path: string,
  options: Omit<FileSource, 'kind' | 'path'> = {},
): FileSource {
  return makeSource<FileSource>({ ...options, kind: 'file', path });
}

/**
 * Describe a part read from an installed package.
 *
 * @param pkg - The package's npm name.
 * @param ref - A part name from the package's `jeeves.content` map, or a
 *   path inside the package: a `ref` containing `/` or ending in `.md` is a
 *   path, anything else a name.
 * @param options - Lookup scope, section, missing-part behaviour.
 * @returns A frozen description; does no I/O.
 * @throws TypeError when an argument is invalid.
 */
export function packageSource(
  pkg: string,
  ref: string,
  options: Omit<PackageSource, 'kind' | 'package' | 'ref'> = {},
): PackageSource {
  return makeSource<PackageSource>({
    ...options,
    kind: 'package',
    package: pkg,
    ref,
  });
}
