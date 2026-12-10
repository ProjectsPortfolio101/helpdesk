/**
 * Walks a Zod 4 schema and reports every string field that could hold free text, and every object
 * that is not strict (ARCH-02a, #12; ARCH-01b security review findings 2 and D).
 */
import { z } from 'zod';

/** A string node is safe only when it is an enum/const, a UUID or a timestamp. */
const SAFE_FORMATS = new Set(['uuid', 'date-time']);

/**
 * Returns the paths of string fields that are not an enum, const, uuid or date-time, plus
 * `<path> (not strict)` for any object that allows extra keys. An empty array means the schema
 * holds only IDs, enums, numbers, booleans and timestamps in a closed shape.
 */
export function findFreeTextFields(schema: z.ZodType): string[] {
  const json = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }) as Record<
    string,
    unknown
  >;
  const found: string[] = [];
  const visit = (node: unknown, path: string): void => {
    if (node === null || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach((child, i) => visit(child, `${path}[${i}]`));
      return;
    }
    const n = node as Record<string, unknown>;
    if (
      n['type'] === 'object' &&
      n['properties'] !== undefined &&
      n['additionalProperties'] !== false
    ) {
      found.push(`${path} (not strict)`);
    }
    const isString =
      n['type'] === 'string' || (Array.isArray(n['type']) && n['type'].includes('string'));
    const safe =
      n['enum'] !== undefined || n['const'] !== undefined || SAFE_FORMATS.has(String(n['format']));
    if (isString && !safe) found.push(path);
    for (const [key, child] of Object.entries(n)) visit(child, `${path}/${key}`);
  };
  visit(json, '#');
  return found;
}
