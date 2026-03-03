#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ZOD_INDEX = resolve(__dirname, '../../../packages/shared-types/src/zod/index.ts');

let src = readFileSync(ZOD_INDEX, 'utf8');

src = src.replace(/^import\s*\{[^}]*\}\s*from\s*['"]@prisma\/client['"];?\s*\n?/m, '');

const ENUM_HEADER =
	'/////////////////////////////////////////\n// ENUMS\n/////////////////////////////////////////';
const enumIdx = src.indexOf(ENUM_HEADER);

if (enumIdx !== -1) {
	const zodImportEnd = src.indexOf('\n', src.indexOf("from 'zod'")) + 1;

	const standaloneHelpers = `
type JsonValue = string | number | boolean | null | { [key: string]: JsonValue } | JsonValue[];
type InputJsonValue = string | number | boolean | { toJSON(): unknown } | { [key: string]: InputJsonValue | null } | (InputJsonValue | null)[];

export type NullableJsonInput = JsonValue | null | 'JsonNull' | 'DbNull';

export const transformJsonNull = (v?: NullableJsonInput) => {
  if (!v || v === 'DbNull') return 'DbNull';
  if (v === 'JsonNull') return 'JsonNull';
  return v;
};

export const JsonValueSchema = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.literal(null),
    z.record(z.string(), z.lazy(() => JsonValueSchema.optional())),
    z.array(z.lazy(() => JsonValueSchema)),
  ])
) as z.ZodType<JsonValue>;

export type JsonValueType = z.infer<typeof JsonValueSchema>;

export const NullableJsonValue = z
  .union([JsonValueSchema, z.literal('DbNull'), z.literal('JsonNull')])
  .nullable()
  .transform((v) => transformJsonNull(v));

export type NullableJsonValueType = z.infer<typeof NullableJsonValue>;

export const InputJsonValueSchema = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.object({ toJSON: z.any() }),
    z.record(z.string(), z.lazy(() => z.union([InputJsonValueSchema, z.literal(null)]))),
    z.array(z.lazy(() => z.union([InputJsonValueSchema, z.literal(null)]))),
  ])
) as z.ZodType<InputJsonValue>;

export type InputJsonValueType = z.infer<typeof InputJsonValueSchema>;

`;
	src = src.substring(0, zodImportEnd) + standaloneHelpers + src.substring(enumIdx);
}

src = src.replace(
	/export const JsonNullValueInputSchema[^;]*;/,
	"export const JsonNullValueInputSchema = z.enum(['JsonNull']).transform((value) => value);"
);

src = src.replace(
	/export const JsonNullValueFilterSchema[^;]*;/,
	"export const JsonNullValueFilterSchema = z.enum(['DbNull','JsonNull','AnyNull']).transform((value) => value);"
);

writeFileSync(ZOD_INDEX, src, 'utf8');
console.log(
	'sanitize-zod: Removed @prisma/client runtime dependency from shared-types zod output.'
);
