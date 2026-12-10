// Finds objects that accept unknown keys inside a declared problem schema (`problemSchemas`).
// ARCH-02a, ADR 0008 section 15 rule 19 (security review M3 and N5).
//
// Why: the error handler sends what the declared schema parses, never the object the error
// carried. That filter only works when every object in the schema drops or refuses the keys it
// does not name. `z.looseObject`, `.passthrough()` and `.catchall(...)` keep them, so a 412 built
// from a database row would send every column again. The generator therefore refuses such a
// schema, at any depth: an intersection keeps the keys of both sides, so
// `z.intersection(Problem, z.looseObject({ ... }))` leaks exactly like a loose root.
import type { z } from 'zod';

/** True for anything Zod built. Structural, not `instanceof`: tests reload the Zod module. */
function isSchema(value: unknown): value is z.ZodType {
  return typeof value === 'object' && value !== null && '_zod' in value;
}

/** A schema's definition as plain keys: `type` plus the child schemas of that type. */
function definitionOf(schema: z.ZodType): Record<string, unknown> {
  return schema._zod.def as unknown as Record<string, unknown>;
}

/**
 * The places inside `root` where an object accepts unknown keys, as readable paths starting with
 * `rootName` (for example `StaleTicketProblem.right` or `FixtureProblem.left.ticket`). Empty when
 * the schema is safe to use as a problem body.
 *
 * - Refused: an object whose catch-all is anything but `never` (`z.looseObject`, `.passthrough()`,
 *   `.catchall(...)`), wherever it sits: the root, either side of an intersection, a union option,
 *   an object field, an array element, or behind optional, nullable, default, lazy and the like.
 * - Allowed: `z.object` (drops unknown keys) and `z.strictObject` (refuses them).
 * - Not judged here: `z.record`, `z.unknown` and `z.any`. They are declared on purpose and named in
 *   the schema; a reviewer sees them. Their children are still walked.
 */
export function looseObjectPaths(root: z.ZodType, rootName: string): string[] {
  const found: string[] = [];
  // A schema may contain itself (`z.lazy`) or be used twice; each is visited once.
  const seen = new Set<z.ZodType>();

  const visit = (schema: z.ZodType, path: string): void => {
    if (seen.has(schema)) return;
    seen.add(schema);
    const definition = definitionOf(schema);

    if (definition['type'] === 'object') {
      const catchall = definition['catchall'];
      if (isSchema(catchall) && definitionOf(catchall)['type'] !== 'never') found.push(path);
    }

    for (const [key, value] of Object.entries(definition)) {
      if (key === 'catchall') continue;
      if (key === 'getter' && typeof value === 'function') {
        // `z.lazy`: the schema is behind a function.
        const inner: unknown = (value as () => unknown)();
        if (isSchema(inner)) visit(inner, path);
      } else if (isSchema(value)) {
        // intersection `left` and `right`, array `element`, `innerType`, pipe `in` and `out`, ...
        visit(value, `${path}.${key}`);
      } else if (Array.isArray(value)) {
        // union `options`, tuple `items`
        value.forEach((item: unknown, index) => {
          if (isSchema(item)) visit(item, `${path}.${key}[${index}]`);
        });
      } else if (key === 'shape' && typeof value === 'object' && value !== null) {
        // object fields
        for (const [field, child] of Object.entries(value)) {
          if (isSchema(child)) visit(child, `${path}.${field}`);
        }
      }
    }
  };

  visit(root, rootName);
  return found;
}
