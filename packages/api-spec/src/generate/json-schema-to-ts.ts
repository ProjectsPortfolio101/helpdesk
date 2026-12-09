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

/** Keywords that say nothing about the shape of a value; a schema of only these accepts anything. */
const ANNOTATIONS = new Set(['description', 'title', 'default', 'examples', 'deprecated']);

/**
 * Keywords this converter cannot express. It stops on them instead of writing `unknown`: a client
 * type that silently says less than the contract is the failure this file exists to prevent.
 * To support one, add its case below and a schema that uses it.
 */
const UNSUPPORTED = ['not', 'prefixItems', 'patternProperties', 'if', 'then', 'else', 'contains'];

/**
 * The TypeScript type for `schema`. `refName` maps a `$ref` to the name of a generated type.
 * Only a schema with no constraints at all (`{}` or `true`) becomes `unknown`; a keyword outside
 * the supported subset throws, naming the schema.
 */
export function schemaToTs(schema: unknown, refName: (ref: string) => string): string {
  if (schema === true || schema === undefined) return 'unknown';
  if (!isObject(schema)) {
    throw new Error(`Client generator: not a JSON Schema: ${JSON.stringify(schema)}`);
  }
  const unsupported = UNSUPPORTED.find((keyword) => keyword in schema);
  if (unsupported !== undefined) {
    throw new Error(
      `Client generator: the keyword "${unsupported}" is not supported ` +
        `(packages/api-spec/src/generate/json-schema-to-ts.ts): ${JSON.stringify(schema)}`,
    );
  }
  if (typeof schema['$ref'] === 'string') return refName(schema['$ref']);
  if ('const' in schema) return JSON.stringify(schema['const']);
  if (Array.isArray(schema['enum'])) {
    return union(schema['enum'].map((value) => JSON.stringify(value)));
  }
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
      if (isObject(schema['properties'])) return objectToTs(schema, refName);
      if (Object.keys(schema).every((keyword) => ANNOTATIONS.has(keyword))) return 'unknown';
      throw new Error(
        `Client generator: cannot turn this schema into a type: ${JSON.stringify(schema)}`,
      );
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
