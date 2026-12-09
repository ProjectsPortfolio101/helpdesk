// Turns the JSON Schema subset that Zod 4 emits into TypeScript type text, for the generated
// client. ARCH-02a, ADR 0008 section 7. The client is built from openapi.json, not from Zod, so
// the widget and web can import its types without loading Zod (repo-structure dependency rules).

type Json = Record<string, unknown>;

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A property key, quoted when it is not a plain identifier (for example `page[size]`). */
export function propertyKey(name: string): string {
  return IDENTIFIER.test(name) ? name : JSON.stringify(name);
}

/** A TSDoc comment for a description, or nothing. */
export function docComment(description: unknown): string {
  if (typeof description !== 'string' || description === '') return '';
  return `/** ${description.replaceAll('*/', '*\\/')} */\n`;
}

function union(parts: string[]): string {
  const unique = [...new Set(parts)];
  return unique.length === 1 ? (unique[0] as string) : `(${unique.join(' | ')})`;
}

/**
 * The TypeScript type for `schema`. `refName` maps a `$ref` to the name of a generated type.
 * Anything outside the subset becomes `unknown`, which is safe: it never claims more than it knows.
 */
export function schemaToTs(schema: unknown, refName: (ref: string) => string): string {
  if (!isObject(schema)) return 'unknown';
  if (typeof schema['$ref'] === 'string') return refName(schema['$ref']);
  if ('const' in schema) return JSON.stringify(schema['const']);
  if (Array.isArray(schema['enum']))
    return union(schema['enum'].map((value) => JSON.stringify(value)));
  for (const key of ['anyOf', 'oneOf'] as const) {
    const options = schema[key];
    if (Array.isArray(options)) return union(options.map((option) => schemaToTs(option, refName)));
  }
  if (Array.isArray(schema['allOf'])) {
    return `(${schema['allOf'].map((part) => schemaToTs(part, refName)).join(' & ')})`;
  }
  const type = schema['type'];
  if (Array.isArray(type)) {
    return union(type.map((single) => schemaToTs({ ...schema, type: single }, refName)));
  }
  switch (type) {
    case 'string':
      return 'string';
    case 'integer':
    case 'number':
      return 'number';
    case 'boolean':
      return 'boolean';
    case 'null':
      return 'null';
    case 'array':
      return `Array<${schemaToTs(schema['items'], refName)}>`;
    case 'object':
      return objectToTs(schema, refName);
    default:
      return isObject(schema['properties']) ? objectToTs(schema, refName) : 'unknown';
  }
}

function objectToTs(schema: Json, refName: (ref: string) => string): string {
  const properties = isObject(schema['properties']) ? schema['properties'] : {};
  const required = new Set(
    Array.isArray(schema['required']) ? (schema['required'] as string[]) : [],
  );
  const additional = schema['additionalProperties'];
  const entries = Object.entries(properties);
  const extra = isObject(additional)
    ? `Record<string, ${schemaToTs(additional, refName)}>`
    : undefined;
  if (entries.length === 0) {
    if (extra !== undefined) return extra;
    return additional === false ? 'Record<string, never>' : 'Record<string, unknown>';
  }
  const lines = entries.map(([name, value]) => {
    const optional = required.has(name) ? '' : '?';
    const description = isObject(value) ? value['description'] : undefined;
    return `${docComment(description)}${propertyKey(name)}${optional}: ${schemaToTs(value, refName)};`;
  });
  const literal = `{\n${lines.join('\n')}\n}`;
  return extra === undefined ? literal : `(${literal} & ${extra})`;
}
