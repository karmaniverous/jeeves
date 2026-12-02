/**
 * A consumer plugin's `jeeves.consumerConfig` declaration: its schema, and
 * reading it for an exact version with `npm view` (read-only, works under
 * `--dry-run` and before the package is on disk).
 *
 * @remarks
 * Declared in the consumer's own `package.json` (spec 5.8, Decision 107):
 *
 * ```json
 * { "jeeves": { "consumerConfig": {
 *   "parent": "server",
 *   "schema": { "type": "object", "properties": { "key": { "type": "string" } } },
 *   "defaults": { },
 *   "secrets": { "key": "pluginKey" }
 * } } }
 * ```
 *
 * `parent` is the parent's component name (its config is
 * `<configRoot>/jeeves-<parent>/config.json`); `schema` is JSON Schema in the
 * supported subset (see `sliceSchema.ts`), compiled with `z.fromJSONSchema`;
 * `defaults` are written where missing; `secrets` maps a slice field to the
 * plugin-config field holding the same seed. An absent field means no
 * declaration. A malformed one fails the command, naming the problem.
 *
 * @module
 */

import { z } from 'zod';

import { getErrorMessage, parseJson } from '../../../../utils.js';
import { type CommandRunner, runChecked } from '../commandRunner.js';
import { NPM_BIN, npmViewFieldArgs } from '../openclawCommands.js';
import { ConsumerConfigError } from './consumerError.js';
import { compileSliceSchema, sliceRootSchema } from './sliceSchema.js';

/** package.json field in which a consumer declares its slice. */
export const CONSUMER_CONFIG_FIELD = 'jeeves.consumerConfig';

/** Reserved slice key listing the slice's secret fields. */
export const SECRETS_KEY = '$secrets';

/** A slice field name (any non-empty name but the reserved one). */
const sliceField = z
  .string()
  .min(1)
  .refine((f) => f !== SECRETS_KEY, `${SECRETS_KEY} is reserved`);

/** Schema of a `jeeves.consumerConfig` declaration. */
export const consumerDeclarationSchema = z
  .strictObject({
    /** Parent component name, e.g. `server`. */
    parent: z.string().regex(/^[a-z][a-z0-9-]*$/),
    /** JSON Schema of the slice (supported subset, root `type: "object"`). */
    schema: sliceRootSchema,
    /** Values written where the slice has none. */
    defaults: z.record(sliceField, z.unknown()).optional(),
    /** Slice field to plugin-config field holding the same seed. */
    secrets: z.record(sliceField, z.string().min(1)).optional(),
  })
  .refine(
    (d) => {
      const fields = Object.values(d.secrets ?? {});
      return new Set(fields).size === fields.length;
    },
    {
      error: 'Two secrets map to one plugin-config field',
      path: ['secrets'],
    },
  )
  .superRefine((d, ctx) => {
    // Fields the installer writes must be ones the schema lists, so they are
    // validated and never reported as dropped.
    // A closed schema without `properties` lists none.
    const properties =
      d.schema.properties ??
      (d.schema.additionalProperties === false ? {} : undefined);
    if (properties === undefined) return;
    for (const key of ['defaults', 'secrets'] as const) {
      for (const field of Object.keys(d[key] ?? {})) {
        if (Object.hasOwn(properties, field)) continue;
        ctx.addIssue({
          code: 'custom',
          path: [key, field],
          message: `${key}.${field} is not in schema.properties`,
        });
      }
    }
  });

/** A consumer's declaration. */
export type ConsumerDeclaration = z.infer<typeof consumerDeclarationSchema>;

/** A declaration with its compiled slice schema. */
export interface CompiledDeclaration {
  /** The declaration. */
  declaration: ConsumerDeclaration;
  /** The slice schema compiled with `z.fromJSONSchema`. */
  sliceSchema: z.ZodType;
}

/**
 * Validate a raw declaration and compile its schema.
 *
 * @param raw - Parsed `jeeves.consumerConfig` value.
 * @param label - `<package>@<version>`, for messages.
 * @returns The compiled declaration.
 * @throws ConsumerConfigError when it is malformed, uses an unsupported
 *   keyword, or `z.fromJSONSchema` rejects its schema.
 */
export function compileDeclaration(
  raw: unknown,
  label: string,
): CompiledDeclaration {
  const parsed = consumerDeclarationSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ConsumerConfigError(
      `${label}: package.json ${CONSUMER_CONFIG_FIELD} is malformed:\n${z.prettifyError(parsed.error)}`,
    );
  }
  try {
    return {
      declaration: parsed.data,
      sliceSchema: compileSliceSchema(parsed.data.schema),
    };
  } catch (error) {
    throw new ConsumerConfigError(
      `${label}: package.json ${CONSUMER_CONFIG_FIELD}.schema can't be compiled: ${getErrorMessage(error)}`,
    );
  }
}

/**
 * Read the declaration a published plugin version makes.
 *
 * @param runner - Command runner.
 * @param packageName - Scoped npm package name.
 * @param version - Exact version.
 * @returns The compiled declaration, or undefined when there is none.
 * @throws ConsumerConfigError when it is malformed.
 */
export async function readConsumerDeclaration(
  runner: CommandRunner,
  packageName: string,
  version: string,
): Promise<CompiledDeclaration | undefined> {
  const { stdout } = await runChecked(
    runner,
    NPM_BIN,
    npmViewFieldArgs(packageName, version, CONSUMER_CONFIG_FIELD),
  );
  const text = stdout.trim();
  if (!text) return undefined;
  const label = `${packageName}@${version}`;
  return compileDeclaration(
    parseJson(text, `Unexpected output for ${label} ${CONSUMER_CONFIG_FIELD}`),
    label,
  );
}
