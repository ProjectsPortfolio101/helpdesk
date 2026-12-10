// The spec lint: checks an OpenAPI 3.1 document against the PRD section 15 conventions and the
// named public list. ARCH-02a, ADR 0008 section 8. Run by a unit test over the committed
// openapi.json (in `pnpm verify` and CI) and by the generate command before it writes anything.
// It reads plain OpenAPI JSON, not Zod, so it checks what clients actually see.
import {
  PUBLIC_PROTECTIONS,
  publicOperations as namedPublicOperations,
  type PublicOperationEntry,
} from '../public-operations/public-operations.ts';

/** The rule a problem breaks. */
export type LintRule =
  | 'operation-id'
  | 'problem-responses'
  | 'cursor-pagination'
  | 'idempotency-key'
  | 'if-match'
  | 'snake-case'
  | 'event-stream'
  | 'public-operation';

/** One broken convention, naming the operation by `<METHOD> <path>` and by operationId. */
export interface LintProblem {
  rule: LintRule;
  /** `<METHOD> <path>`, for example `POST /tickets`. */
  operation: string;
  operationId: string;
  /** Starts with the operation and its operationId, then says what to fix. */
  message: string;
}

/** Options for `lintSpec`. */
export interface LintSpecOptions {
  /** The named public list to check against. Defaults to `@helpdesk/api-spec/public-operations`. */
  publicOperations?: readonly PublicOperationEntry[];
}

type Json = Record<string, unknown>;

const HTTP_METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];
const UNSAFE_METHODS = new Set(['post', 'put', 'patch', 'delete']);
const PROBLEM_REF = '#/components/schemas/Problem';
const PROBLEM_MEDIA_TYPE = 'application/problem+json';
const EVENT_STREAM_MEDIA_TYPE = 'text/event-stream';
/** Where a Server-Sent Events response names the schema of its events (ADR 0008 section 12). */
const EVENT_SCHEMA_KEY = 'x-event-schema';
const COMPONENT_PREFIX = '#/components/schemas/';
const MAX_PAGE_SIZE = 100;
/** Property names (PRD section 15). */
const SNAKE_CASE = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/;
/** Query parameter names: snake_case, with bracketed snake_case parts such as `page[size]`. */
const QUERY_NAME = /^[a-z][a-z0-9]*(_[a-z0-9]+)*(\[[a-z][a-z0-9]*(_[a-z0-9]+)*\])*$/;
/** The one operation the If-Match rule names (story ARCH-02a, "Updates a ticket"). */
const TICKET_UPDATE = { method: 'patch', path: '/tickets/{id}' };

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Follows local `$ref`s (`#/a/b`) until it reaches a non-reference node. */
function resolve(document: Json, node: unknown, seen = new Set<string>()): Json | undefined {
  if (!isObject(node)) return undefined;
  const ref = node['$ref'];
  if (typeof ref !== 'string') return node;
  if (!ref.startsWith('#/') || seen.has(ref)) return undefined;
  seen.add(ref);
  let target: unknown = document;
  for (const raw of ref.slice(2).split('/')) {
    const key = raw.replaceAll('~1', '/').replaceAll('~0', '~');
    target = isObject(target) ? target[key] : undefined;
  }
  return resolve(document, target, seen);
}

/** True when `schema` is the shared Problem schema or a schema built on it with `allOf`. */
function isProblemSchema(document: Json, schema: unknown, depth = 0): boolean {
  if (!isObject(schema) || depth > 5) return false;
  if (schema['$ref'] === PROBLEM_REF) return true;
  const target = resolve(document, schema);
  const allOf = target?.['allOf'];
  return Array.isArray(allOf) && allOf.some((part) => isProblemSchema(document, part, depth + 1));
}

/** The schema of a response or request body for one media type, as written (`$ref` kept). */
function rawMediaSchema(document: Json, holder: unknown, mediaType: string): unknown {
  const content = resolve(document, holder)?.['content'];
  if (!isObject(content)) return undefined;
  const media = content[mediaType];
  return isObject(media) ? media['schema'] : undefined;
}

/** The same schema with its `$ref` resolved. */
function mediaSchema(document: Json, holder: unknown, mediaType: string): Json | undefined {
  return resolve(document, rawMediaSchema(document, holder, mediaType));
}

/**
 * Every schema under a request body or response, for every media type. A Server-Sent Events
 * response also counts its event schema, so event properties are checked like any other.
 */
function contentSchemas(document: Json, holder: unknown): unknown[] {
  const content = resolve(document, holder)?.['content'];
  if (!isObject(content)) return [];
  return Object.values(content).flatMap((media) =>
    isObject(media) ? [media['schema'], media[EVENT_SCHEMA_KEY]] : [],
  );
}

/**
 * A list returns a collection: an array, or an object whose properties include an array and,
 * apart from `meta` and `links`, no single nested record. `{ ticket: {...}, users: [...] }` is one
 * ticket with side-loads, not a list.
 */
function isCollection(document: Json, schema: Json | undefined): boolean {
  if (schema === undefined) return false;
  if (schema['type'] === 'array') return true;
  const properties = schema['properties'];
  if (!isObject(properties)) return false;
  let hasArray = false;
  for (const [name, value] of Object.entries(properties)) {
    const property = resolve(document, value);
    if (property?.['type'] === 'array') hasArray = true;
    else if (name !== 'meta' && name !== 'links' && isRecordSchema(property)) return false;
  }
  return hasArray;
}

function isRecordSchema(schema: Json | undefined): boolean {
  return schema !== undefined && (schema['type'] === 'object' || isObject(schema['properties']));
}

/** True when `schema.properties[first].properties[second]` exists. */
function hasNestedProperty(document: Json, schema: Json, first: string, second: string): boolean {
  const outer = schema['properties'];
  if (!isObject(outer)) return false;
  const inner = resolve(document, outer[first])?.['properties'];
  return isObject(inner) && second in inner;
}

/** Collects every property name reachable from `schema`, following `$ref`s once each. */
function collectPropertyNames(
  document: Json,
  schema: unknown,
  names: Set<string>,
  seen: Set<string>,
) {
  if (Array.isArray(schema)) {
    for (const item of schema) collectPropertyNames(document, item, names, seen);
    return;
  }
  if (!isObject(schema)) return;
  const ref = schema['$ref'];
  if (typeof ref === 'string') {
    if (seen.has(ref)) return;
    seen.add(ref);
    collectPropertyNames(document, resolve(document, schema), names, seen);
    return;
  }
  const properties = schema['properties'];
  if (isObject(properties)) {
    for (const [name, value] of Object.entries(properties)) {
      names.add(name);
      collectPropertyNames(document, value, names, seen);
    }
  }
  for (const key of ['items', 'additionalProperties', 'not', 'contains', 'unevaluatedProperties']) {
    collectPropertyNames(document, schema[key], names, seen);
  }
  for (const key of ['allOf', 'anyOf', 'oneOf', 'prefixItems']) {
    collectPropertyNames(document, schema[key], names, seen);
  }
}

/**
 * True when the operation cannot be called without a session: its security list is not empty and
 * EVERY alternative asks for the `session` scheme. `[{}, { session: [] }]` (a session is read when
 * sent, but not needed) therefore needs no session and must be on the named public list.
 */
function requiresSession(security: unknown): boolean {
  return (
    Array.isArray(security) &&
    security.length > 0 &&
    security.every((requirement) => isObject(requirement) && 'session' in requirement)
  );
}

/**
 * Lints an OpenAPI 3.1 document. Returns `[]` when every operation follows the conventions.
 * Each problem names its operation by `<METHOD> <path>` and operationId.
 */
export function lintSpec(document: object, options: LintSpecOptions = {}): LintProblem[] {
  const doc = document as Json;
  const publicList = options.publicOperations ?? namedPublicOperations;
  const problems: LintProblem[] = [];
  const paths = isObject(doc['paths']) ? doc['paths'] : {};

  for (const [path, rawItem] of Object.entries(paths)) {
    const item = resolve(doc, rawItem);
    if (item === undefined) continue;
    const sharedParameters = Array.isArray(item['parameters']) ? item['parameters'] : [];

    for (const method of HTTP_METHODS) {
      const operation = item[method];
      if (!isObject(operation)) continue;
      const label = `${method.toUpperCase()} ${path}`;
      const operationId =
        typeof operation['operationId'] === 'string'
          ? operation['operationId']
          : '(no operationId)';
      const report = (rule: LintRule, message: string) =>
        problems.push({
          rule,
          operation: label,
          operationId,
          message: `${label} (${operationId}): ${message}`,
        });

      if (operationId === '(no operationId)') report('operation-id', 'declare an operationId');

      const parameters = [
        ...sharedParameters,
        ...(Array.isArray(operation['parameters']) ? operation['parameters'] : []),
      ]
        .map((parameter) => resolve(doc, parameter))
        .filter((parameter): parameter is Json => parameter !== undefined);
      const findParameter = (location: string, name: string) =>
        parameters.find(
          (p) =>
            p['in'] === location &&
            typeof p['name'] === 'string' &&
            (location === 'header' ? p['name'].toLowerCase() === name : p['name'] === name),
        );
      const responses = isObject(operation['responses']) ? operation['responses'] : {};

      // RFC 9457: at least one 4xx and a default, and every error uses the shared Problem schema.
      const statuses = Object.keys(responses);
      if (!statuses.some((status) => /^4(\d\d|XX)$/.test(status))) {
        report(
          'problem-responses',
          'declare at least one 4xx response with the RFC 9457 Problem schema',
        );
      }
      if (!statuses.includes('default')) {
        report('problem-responses', 'declare a default response with the RFC 9457 Problem schema');
      }
      for (const status of statuses) {
        if (status !== 'default' && !/^[45]/.test(status)) continue;
        const schema = rawMediaSchema(doc, responses[status], PROBLEM_MEDIA_TYPE);
        if (schema === undefined) {
          report('problem-responses', `response ${status} must be ${PROBLEM_MEDIA_TYPE}`);
        } else if (!isProblemSchema(doc, schema)) {
          report('problem-responses', `response ${status} must use ${PROBLEM_REF} (or allOf it)`);
        }
      }

      // Cursor pagination on every list.
      const listSchema =
        method === 'get' ? mediaSchema(doc, responses['200'], 'application/json') : undefined;
      if (listSchema !== undefined && isCollection(doc, listSchema)) {
        const size = findParameter('query', 'page[size]');
        const maximum = resolve(doc, size?.['schema'])?.['maximum'];
        if (size === undefined) {
          report('cursor-pagination', 'a list must accept the page[size] query parameter');
        } else if (typeof maximum !== 'number' || maximum > MAX_PAGE_SIZE) {
          report(
            'cursor-pagination',
            `page[size] must declare a maximum of at most ${MAX_PAGE_SIZE}`,
          );
        }
        if (findParameter('query', 'page[after]') === undefined) {
          report('cursor-pagination', 'a list must accept the page[after] query parameter');
        }
        if (!hasNestedProperty(doc, listSchema, 'meta', 'has_more')) {
          report('cursor-pagination', 'a list response must include meta.has_more');
        }
        if (!hasNestedProperty(doc, listSchema, 'links', 'next')) {
          report('cursor-pagination', 'a list response must include links.next');
        }
      }

      // Idempotency-Key on every unsafe method.
      if (UNSAFE_METHODS.has(method) && findParameter('header', 'idempotency-key') === undefined) {
        report('idempotency-key', 'an unsafe operation must accept the Idempotency-Key header');
      }

      // If-Match and 412 on ticket updates.
      if (method === TICKET_UPDATE.method && path === TICKET_UPDATE.path) {
        if (findParameter('header', 'if-match')?.['required'] !== true) {
          report('if-match', 'a ticket update must require the If-Match header');
        }
        if (!statuses.includes('412')) {
          report('if-match', 'a ticket update must declare the 412 response for a stale If-Match');
        }
      }

      // snake_case: parameter names and every request and response property.
      for (const parameter of parameters) {
        const name = parameter['name'];
        if (typeof name !== 'string') continue;
        if (parameter['in'] === 'query' && !QUERY_NAME.test(name)) {
          report('snake-case', `query parameter "${name}" is not snake_case`);
        }
        if (parameter['in'] === 'path' && !SNAKE_CASE.test(name)) {
          report('snake-case', `path parameter "${name}" is not snake_case`);
        }
      }
      const names = new Set<string>();
      const seen = new Set<string>();
      for (const schema of contentSchemas(doc, operation['requestBody'])) {
        collectPropertyNames(doc, schema, names, seen);
      }
      for (const response of Object.values(responses)) {
        for (const schema of contentSchemas(doc, response))
          collectPropertyNames(doc, schema, names, seen);
      }
      for (const name of [...names].sort()) {
        if (!SNAKE_CASE.test(name)) report('snake-case', `property "${name}" is not snake_case`);
      }

      // A Server-Sent Events response names the schema of its events.
      for (const [status, response] of Object.entries(responses)) {
        const content = resolve(doc, response)?.['content'];
        const media = isObject(content) ? content[EVENT_STREAM_MEDIA_TYPE] : undefined;
        if (!isObject(media)) continue;
        const eventSchema = media[EVENT_SCHEMA_KEY];
        const ref = isObject(eventSchema) ? eventSchema['$ref'] : undefined;
        if (typeof ref !== 'string' || !ref.startsWith(COMPONENT_PREFIX)) {
          report(
            'event-stream',
            `response ${status} is ${EVENT_STREAM_MEDIA_TYPE} and must name its events with ` +
              `${EVENT_SCHEMA_KEY}: { $ref: ${COMPONENT_PREFIX}<Name> }`,
          );
        } else if (resolve(doc, eventSchema) === undefined) {
          report('event-stream', `response ${status}: ${EVENT_SCHEMA_KEY} ${ref} does not exist`);
        }
      }

      // Unauthenticated access is explicit: on the named list, with a known protection.
      const security = operation['security'] ?? doc['security'] ?? [];
      if (!requiresSession(security)) {
        const entry = publicList.find(
          (candidate) =>
            candidate.method.toUpperCase() === method.toUpperCase() && candidate.path === path,
        );
        if (entry === undefined) {
          report(
            'public-operation',
            'needs no session but is not on the named public list ' +
              '(packages/api-spec/src/public-operations/public-operations.ts)',
          );
        } else {
          if (entry.operationId !== operationId) {
            report(
              'public-operation',
              `the public list names this operation "${entry.operationId}"`,
            );
          }
          const protection: unknown = (entry as Partial<PublicOperationEntry>).protection;
          if (
            typeof protection !== 'string' ||
            !(PUBLIC_PROTECTIONS as readonly string[]).includes(protection)
          ) {
            report(
              'public-operation',
              `its public list entry must declare a protection: one of ${PUBLIC_PROTECTIONS.join(', ')}`,
            );
          }
        }
      }
    }
  }
  return problems;
}
