// Building blocks for the PRD section 15 conventions: IDs, timestamps, cursor pagination,
// side-loading, Idempotency-Key and If-Match. ARCH-02a, ADR 0008 section 3.
// Resource files use these instead of writing their own, so every endpoint behaves the same way.
import { z } from 'zod';
import { named } from './registry.ts';

/** A UUID (ADR 0003: the database makes UUIDv7, but any RFC 9562 UUID is accepted on input). */
export const Uuid = z.uuid();

/** A UTC instant in ISO 8601 with `Z`, for example `2026-12-09T10:15:00.000Z`. No offsets. */
export const Timestamp = z.iso.datetime();

/** Largest page a list returns (PRD section 15). */
export const MAX_PAGE_SIZE = 100;
/** Page size when `page[size]` is not sent. */
export const DEFAULT_PAGE_SIZE = 50;

/** `page[size]`: query strings arrive as text, so it is coerced to an integer. */
export const PageSize = z.coerce
  .number()
  .int()
  .min(1)
  .max(MAX_PAGE_SIZE)
  .default(DEFAULT_PAGE_SIZE)
  .describe(`Items per page, 1 to ${MAX_PAGE_SIZE}`);

/** `page[after]`: the opaque cursor from `meta.after_cursor` of the previous page. */
export const PageAfter = z
  .string()
  .min(1)
  .max(512)
  .describe('Opaque cursor from meta.after_cursor of the previous page');

/** Pagination facts returned with every list. */
export const PageMeta = named(
  'PageMeta',
  z.object({
    has_more: z.boolean().describe('True when another page follows'),
    after_cursor: z.string().nullable().describe('Pass as page[after] to get the next page'),
  }),
  'Cursor pagination state of a list response.',
);

/** Links returned with every list. */
export const PageLinks = named(
  'PageLinks',
  z.object({
    next: z.string().nullable().describe('URL of the next page, or null on the last page'),
  }),
  'Navigation links of a list response.',
);

/**
 * The `include` query parameter for side-loading: a comma-separated subset of `allowed`, for
 * example `include=users,groups`. Each side-load comes back once, as a top-level array.
 */
export function includeParam(allowed: readonly [string, ...string[]]) {
  const alternatives = allowed.join('|');
  return z
    .string()
    .regex(new RegExp(`^(${alternatives})(,(${alternatives}))*$`))
    .optional()
    .describe(`Comma-separated side-loads: ${allowed.join(', ')}`);
}

/**
 * The query object of a list operation: `page[size]`, `page[after]`, and the side-loads it
 * allows (pass none for a list without side-loads), plus any filters in `extra`.
 */
export function listQuery<const Extra extends z.ZodRawShape = Record<never, never>>(
  include: readonly [string, ...string[]] | null,
  extra?: Extra,
) {
  return z.object({
    'page[size]': PageSize,
    'page[after]': PageAfter.optional(),
    ...(include === null ? {} : { include: includeParam(include) }),
    ...((extra ?? {}) as Extra),
  });
}

/**
 * The body of a list response: `{ <key>: [...], meta, links }` plus optional side-load arrays.
 * Register the result with `named('<Resource>ListResponse', ...)`.
 */
export function listResponse<
  const Key extends string,
  Item extends z.ZodType,
  const Sideloads extends Record<string, z.ZodType> = Record<never, never>,
>(key: Key, item: Item, sideloads?: Sideloads) {
  const loads: Record<string, z.ZodOptional<z.ZodArray<z.ZodType>>> = {};
  for (const [name, schema] of Object.entries(sideloads ?? {})) {
    loads[name] = z.array(schema).optional();
  }
  return z.object({
    [key]: z.array(item),
    meta: PageMeta,
    links: PageLinks,
    ...loads,
  } as { [K in Key]: z.ZodArray<Item> } & {
    meta: typeof PageMeta;
    links: typeof PageLinks;
  } & { [K in keyof Sideloads]: z.ZodOptional<z.ZodArray<Sideloads[K]>> });
}

/** An `Idempotency-Key` value (PRD section 15: stored 24 hours). */
export const IdempotencyKey = z
  .string()
  .min(1)
  .max(255)
  .describe('Client-chosen key; a retry with the same key and body returns the first result');

/**
 * An `If-Match` value: the strong ETag from the last read, in quotes. `*` is refused: a blind
 * overwrite is exactly what If-Match exists to stop.
 */
export const IfMatch = z
  .string()
  .regex(/^"[^"*]+"$/)
  .describe('The ETag header from your last read of this record, quotes included');

/**
 * Headers of an unsafe operation. Header names are lower case (Fastify lower-cases them); the
 * generator writes them as `Idempotency-Key` in openapi.json. The object is loose so that every
 * other header (cookie, content-type) passes through untouched.
 */
export const unsafeHeaders = z.looseObject({
  'idempotency-key': IdempotencyKey.optional(),
});

/** Headers of an update guarded by optimistic concurrency: `If-Match` required. */
export const ifMatchHeaders = z.looseObject({
  'if-match': IfMatch,
  'idempotency-key': IdempotencyKey.optional(),
});
