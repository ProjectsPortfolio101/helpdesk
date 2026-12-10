// Builds the OpenAPI 3.1 document from the Zod contract, in memory, with no file writes.
// ARCH-02a, ADR 0008 section 1. Generator: Zod 4's own `z.toJSONSchema` (JSON Schema 2020-12, the
// dialect OpenAPI 3.1 uses) plus this file; no third-party OpenAPI library.
// Output is deterministic (sorted paths, methods and components; no timestamps), so the committed
// openapi.json only changes when the contract does, and the drift test can compare them.
import { z } from 'zod';
import { PROBLEM_MEDIA_TYPE, Problem } from '../problems/problem.ts';
import { publicOperations } from '../public-operations/public-operations.ts';
import { END_USER_CAPABILITIES } from '../schemas/capabilities.ts';
import type { OperationDefinition, SuccessStatus } from '../schemas/operation.ts';
import { operations } from '../schemas/operations.ts';
import { contractRegistry } from '../schemas/registry.ts';
import { looseObjectPaths } from './loose-problem-schema.ts';

type Json = Record<string, unknown>;

/** The OpenAPI version written to the document. */
export const OPENAPI_VERSION = '3.1.0';

const COMPONENT_PREFIX = '#/components/schemas/';
const METHOD_ORDER = ['get', 'post', 'put', 'patch', 'delete'] as const;
const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
/** The media type of a Server-Sent Events response (ADR 0008 section 12). */
export const EVENT_STREAM_MEDIA_TYPE = 'text/event-stream';
/** Every `visitor_token` operation lives under this path: the token is bound to one chat. */
const VISITOR_PATH_PREFIX = '/chat/sessions';

/** Descriptions of the error statuses, in the document. */
const ERROR_DESCRIPTIONS: Record<number, string> = {
  400: 'The request breaks the contract; errors[] names each invalid field',
  401: 'No valid session or token',
  403: 'The caller lacks the capability',
  404: "Not found, or outside the caller's workspace or scope",
  409: 'The record is in a state that does not allow this change, or this Idempotency-Key is still running',
  410: 'The record existed and was removed on purpose',
  412: 'If-Match does not match the current ETag',
  413: 'The request body itself is too large (a declared file size is a 422)',
  415: 'The request body is not application/json (a declared file type is a 422)',
  422: 'The request breaks a business rule, or this Idempotency-Key was used with another body',
  428: 'If-Match is required',
  429: 'Rate limit exceeded; retry after Retry-After seconds',
  503: 'A dependency is unavailable',
};

/**
 * Server variables carry a default only: the validator the tests use (swagger-parser 13) refuses
 * `description` on a server variable, so the server's own description explains both.
 */
const SERVER_VARIABLES = {
  subdomain: { default: 'demo' },
  domain: { default: 'example.com' },
};

/**
 * The contract as plain definitions. `operations` is a tuple of exact types (so the Fastify
 * adapter can type each handler); the generator only needs the common shape.
 */
const contractOperations: readonly OperationDefinition[] = operations;

/** A path: `/segment` parts in snake_case, or `{snake_case}` placeholders. */
const PATH_PATTERN = /^(\/([a-z][a-z0-9_]*|\{[a-z][a-z0-9_]*\}))+$/;

/** The component name of a named schema, or a clear error naming the operation. */
function componentRef(schema: z.ZodType, where: string): { $ref: string; id: string } {
  const id = contractRegistry.get(schema)?.id;
  if (id === undefined) {
    throw new Error(`${where}: register the schema with named('<Name>', ...) (ADR 0008).`);
  }
  return { $ref: `${COMPONENT_PREFIX}${id}`, id };
}

/** Removes the keywords Zod stamps on a root schema that do not belong inside a document. */
function stripRoot(schema: Json): Json {
  const { $schema: _schema, $id: _id, id: _legacyId, ...rest } = schema;
  return rest;
}

/** Header names as written in the document: `idempotency-key` becomes `Idempotency-Key`. */
export function canonicalHeaderName(name: string): string {
  return name
    .split('-')
    .map((part) => (part === '' ? part : part[0]?.toUpperCase() + part.slice(1)))
    .join('-');
}

/** OpenAPI parameters for one location, from a Zod object (request side, so `io: 'input'`). */
function parametersFor(
  location: 'path' | 'query' | 'header',
  object: z.ZodObject | undefined,
): Json[] {
  if (object === undefined) return [];
  const json = z.toJSONSchema(object, {
    target: 'draft-2020-12',
    io: 'input',
    unrepresentable: 'throw',
  }) as Json;
  const properties = (json['properties'] ?? {}) as Record<string, Json>;
  const required = new Set((json['required'] ?? []) as string[]);
  return Object.entries(properties).map(([name, schema]) => {
    const { description, ...rest } = schema;
    return {
      name: location === 'header' ? canonicalHeaderName(name) : name,
      in: location,
      required: location === 'path' ? true : required.has(name),
      ...(typeof description === 'string' ? { description } : {}),
      schema: stripRoot(rest),
    };
  });
}

/** The security requirement list for an operation (ADR 0008 section 5). */
function securityFor(operation: OperationDefinition): Json[] {
  switch (operation.access.kind) {
    case 'session':
      return UNSAFE_METHODS.has(operation.method) ? [{ session: [], csrf: [] }] : [{ session: [] }];
    case 'visitor_token':
      return [{ visitor_token: [] }];
    case 'public':
      // `[{}, { session }]` is OpenAPI for "works without a credential, and also reads the session
      // when one is sent". The spec lint treats it as needing no session (it must be on the list).
      if (operation.access.session !== 'optional') return [];
      return UNSAFE_METHODS.has(operation.method)
        ? [{}, { session: [], csrf: [] }]
        : [{}, { session: [] }];
  }
}

/** True when the operation answers with Server-Sent Events instead of one JSON body. */
function isEventStream(operation: OperationDefinition): boolean {
  return Object.values(operation.responses).some(
    (response) => response.mediaType === EVENT_STREAM_MEDIA_TYPE,
  );
}

/** Error statuses: the standard set for this operation plus its extras, ascending. */
function errorStatuses(operation: OperationDefinition): number[] {
  const statuses = new Set<number>([400, 429, ...(operation.errors ?? [])]);
  if (operation.access.kind !== 'public') {
    statuses.add(401);
    statuses.add(403);
  }
  if (operation.path.includes('{')) statuses.add(404);
  // Idempotency-Key answers: 409 while the first request still runs, 422 for a reused key.
  // Public and Better Auth operations never store a response (ADR 0008 section 3), and a stream
  // cannot be replayed (section 12), so not there.
  if (
    UNSAFE_METHODS.has(operation.method) &&
    operation.access.kind !== 'public' &&
    operation.servedBy === undefined &&
    !isEventStream(operation)
  ) {
    statuses.add(409);
    statuses.add(422);
  }
  return [...statuses].sort((a, b) => a - b);
}

function problemContent(ref: string): Json {
  return { [PROBLEM_MEDIA_TYPE]: { schema: { $ref: ref } } };
}

/** Checks that holds across the whole contract; throws with a message naming what to fix. */
function assertContractShape(): void {
  const ids = new Set<string>();
  const routes = new Set<string>();
  for (const operation of contractOperations) {
    const route = `${operation.method} ${operation.path}`;
    if (!/^[a-z][A-Za-z0-9]*$/.test(operation.operationId)) {
      throw new Error(`${route}: operationId "${operation.operationId}" must be camelCase.`);
    }
    if (ids.has(operation.operationId)) {
      throw new Error(`operationId "${operation.operationId}" is used twice.`);
    }
    if (routes.has(route)) throw new Error(`${route} is declared twice.`);
    if (!PATH_PATTERN.test(operation.path)) {
      throw new Error(
        `${route} (${operation.operationId}): path segments must be snake_case or {snake_case}.`,
      );
    }
    ids.add(operation.operationId);
    routes.add(route);

    // One credential per operation, and each kind has its own place (ADR 0008 section 5).
    if (
      operation.access.kind === 'visitor_token' &&
      operation.path !== VISITOR_PATH_PREFIX &&
      !operation.path.startsWith(`${VISITOR_PATH_PREFIX}/`)
    ) {
      throw new Error(
        `${route} (${operation.operationId}): a visitor_token operation must live under ` +
          `${VISITOR_PATH_PREFIX} (the token is bound to one chat).`,
      );
    }
    if (
      operation.access.kind === 'session' &&
      operation.access.audience === 'all' &&
      !(END_USER_CAPABILITIES as readonly string[]).includes(operation.access.capability)
    ) {
      throw new Error(
        `${route} (${operation.operationId}): audience 'all' needs a capability end users hold ` +
          `(END_USER_CAPABILITIES); "${operation.access.capability}" is staff only.`,
      );
    }
    // A stream is the 200 answer, the only success answer, and has a named event schema.
    const successes = Object.entries(operation.responses);
    const streams = successes.filter(
      ([, response]) => response.mediaType === EVENT_STREAM_MEDIA_TYPE,
    );
    if (
      streams.length > 0 &&
      (successes.length !== 1 || streams[0]?.[0] !== '200' || streams[0][1].schema === undefined)
    ) {
      throw new Error(
        `${route} (${operation.operationId}): a ${EVENT_STREAM_MEDIA_TYPE} response must be the ` +
          'only success response, with status 200 and a named event schema (ADR 0008 section 12).',
      );
    }

    // A declared problem schema is the filter on an error body (section 15 rule 19): it must not
    // accept unknown keys anywhere, or the error handler would send whatever the error carried.
    for (const [status, schema] of Object.entries(operation.problemSchemas ?? {})) {
      const name = contractRegistry.get(schema)?.id ?? 'schema';
      const loose = looseObjectPaths(schema, name);
      if (loose.length > 0) {
        throw new Error(
          `${route} (${operation.operationId}): the problem schema for status ${status} accepts ` +
            `unknown keys at ${loose.join(', ')}. The error handler sends what this schema ` +
            'parses, so an unknown key would reach the client. Build it from z.object or ' +
            'z.strictObject, never z.looseObject, .passthrough() or .catchall(), also inside an ' +
            'intersection (ADR 0008 section 15 rule 19).',
        );
      }
    }

    const placeholders = [...operation.path.matchAll(/\{([^}]+)\}/g)].map((match) => match[1]);
    const declared = Object.keys(operation.params?.shape ?? {});
    if (placeholders.join(',') !== declared.join(',')) {
      throw new Error(
        `${route} (${operation.operationId}): params must declare exactly {${placeholders.join(', ')}}.`,
      );
    }
  }
  for (const entry of publicOperations) {
    const match = contractOperations.find(
      (operation) => operation.method === entry.method && operation.path === entry.path,
    );
    if (match === undefined) {
      throw new Error(
        `Public list entry ${entry.method} ${entry.path} has no operation in the contract: ` +
          'remove it or add the operation (ADR 0008 section 5).',
      );
    }
    if (match.access.kind !== 'public' && match.access.kind !== 'visitor_token') {
      throw new Error(
        `Public list entry ${entry.method} ${entry.path} names an operation that needs a session.`,
      );
    }
  }
}

/** All `$ref` component IDs used anywhere inside `node`. */
function referencedIds(node: unknown, into: Set<string>): Set<string> {
  if (Array.isArray(node)) {
    for (const item of node) referencedIds(item, into);
  } else if (typeof node === 'object' && node !== null) {
    for (const [key, value] of Object.entries(node)) {
      if (key === '$ref' && typeof value === 'string' && value.startsWith(COMPONENT_PREFIX)) {
        into.add(value.slice(COMPONENT_PREFIX.length));
      } else {
        referencedIds(value, into);
      }
    }
  }
  return into;
}

/** The components reachable from `roots` in one conversion. */
function closure(roots: Set<string>, schemas: Record<string, Json>): Set<string> {
  const reached = new Set<string>();
  const queue = [...roots];
  while (queue.length > 0) {
    const id = queue.pop() as string;
    if (reached.has(id)) continue;
    const schema = schemas[id];
    if (schema === undefined) throw new Error(`Component "${id}" is referenced but not named.`);
    reached.add(id);
    for (const next of referencedIds(schema, new Set())) queue.push(next);
  }
  return reached;
}

/**
 * The paths of object schemas inside `node` that accept unknown keys. Request bodies must refuse
 * them (`z.strictObject`), so a misspelt or smuggled field (`tenant_id`, `role`) is a 400 naming
 * it and never silently dropped. Maps (`z.record`) declare no properties and are left alone.
 */
function looseObjects(node: unknown, path: string, into: string[] = []): string[] {
  if (Array.isArray(node)) {
    node.forEach((item, index) => looseObjects(item, `${path}[${index}]`, into));
  } else if (typeof node === 'object' && node !== null) {
    const schema = node as Json;
    if (
      typeof schema['properties'] === 'object' &&
      schema['properties'] !== null &&
      schema['additionalProperties'] !== false
    ) {
      into.push(path);
    }
    for (const [key, value] of Object.entries(schema)) {
      if (key !== 'default' && key !== 'const' && key !== 'enum' && key !== 'examples') {
        looseObjects(value, `${path}/${key}`, into);
      }
    }
  }
  return into;
}

/**
 * Converts the named schemas twice, as requests see them (`io: 'input'`: defaults optional) and as
 * responses see them (`io: 'output'`), and keeps each component in the form its users need.
 * A component used on both sides must convert identically, or the build stops.
 */
function buildComponents(requestRoots: Set<string>, responseRoots: Set<string>): Json {
  const convert = (io: 'input' | 'output') =>
    z.toJSONSchema(contractRegistry, {
      target: 'draft-2020-12',
      io,
      unrepresentable: 'throw',
      cycles: 'ref',
      reused: 'inline',
      uri: (id) => `${COMPONENT_PREFIX}${id}`,
    }).schemas as Record<string, Json>;
  const requestSide = convert('input');
  const responseSide = convert('output');
  const requestIds = closure(requestRoots, requestSide);
  const responseIds = closure(responseRoots, responseSide);

  const components: Json = {};
  for (const id of [...new Set([...requestIds, ...responseIds])].sort()) {
    const asRequest = requestIds.has(id) ? stripRoot(requestSide[id] as Json) : undefined;
    const asResponse = responseIds.has(id) ? stripRoot(responseSide[id] as Json) : undefined;
    if (
      asRequest !== undefined &&
      asResponse !== undefined &&
      JSON.stringify(asRequest) !== JSON.stringify(asResponse)
    ) {
      throw new Error(
        `Component "${id}" is used in a request and a response but differs between them ` +
          '(defaults, coercion or strictness). Name a separate request schema (ADR 0008).',
      );
    }
    if (asRequest !== undefined) {
      const loose = looseObjects(asRequest, id);
      if (loose.length > 0) {
        throw new Error(
          `Request schema "${id}" accepts unknown keys at ${loose.join(', ')}. ` +
            'Use z.strictObject for every object in a request body (ADR 0008).',
        );
      }
    }
    components[id] = asRequest ?? asResponse;
  }
  return components;
}

/** The OpenAPI operation object for one contract operation. */
function operationObject(
  operation: OperationDefinition,
  requestRoots: Set<string>,
  responseRoots: Set<string>,
): Json {
  const where = `${operation.method} ${operation.path} (${operation.operationId})`;
  const result: Json = {
    operationId: operation.operationId,
    summary: operation.summary,
    ...(operation.description === undefined ? {} : { description: operation.description }),
    tags: [operation.tag],
  };
  if (operation.base === 'root') {
    result['servers'] = [
      {
        url: 'https://{subdomain}.{domain}',
        description: 'The workspace host root, outside /api/v1',
        variables: SERVER_VARIABLES,
      },
    ];
  } else if (operation.base === 'apex') {
    result['servers'] = [
      {
        url: 'https://{domain}/api/v1',
        description: 'The apex API, used before a workspace exists',
        variables: { domain: SERVER_VARIABLES.domain },
      },
    ];
  }
  result['security'] = securityFor(operation);

  const parameters = [
    ...parametersFor('path', operation.params),
    ...parametersFor('query', operation.query),
    ...parametersFor('header', operation.headers),
  ];
  if (parameters.length > 0) result['parameters'] = parameters;

  if (operation.body !== undefined) {
    const body = componentRef(operation.body, `${where} request body`);
    requestRoots.add(body.id);
    result['requestBody'] = {
      required: true,
      content: { 'application/json': { schema: { $ref: body.$ref } } },
    };
  }

  const responses: Json = {};
  const successStatuses = Object.keys(operation.responses)
    .map(Number)
    .sort((a, b) => a - b) as SuccessStatus[];
  for (const status of successStatuses) {
    const response = operation.responses[status];
    if (response === undefined) continue;
    const entry: Json = { description: response.description };
    if (response.etag === true) {
      entry['headers'] = {
        ETag: {
          description: 'Strong ETag of the record; send it back in If-Match to change it',
          schema: { type: 'string' },
        },
      };
    }
    if (response.schema !== undefined) {
      const ref = componentRef(response.schema, `${where} response ${status}`);
      responseRoots.add(ref.id);
      entry['content'] =
        response.mediaType === EVENT_STREAM_MEDIA_TYPE
          ? {
              // OpenAPI 3.1 cannot describe the items of a stream, so the body is a string and
              // the events are named in `x-event-schema` (the spec lint requires it).
              [EVENT_STREAM_MEDIA_TYPE]: {
                schema: {
                  type: 'string',
                  description:
                    'Server-Sent Events, UTF-8, lines end with \\n. Each event is `event: <type>` ' +
                    'and one `data:` line holding one JSON object that fits x-event-schema, ' +
                    'then a blank line. Lines starting with `:` are keep-alive comments.',
                },
                'x-event-schema': { $ref: ref.$ref },
              },
            }
          : { 'application/json': { schema: { $ref: ref.$ref } } };
    }
    responses[String(status)] = entry;
  }
  const problemRef = componentRef(Problem, 'Problem');
  responseRoots.add(problemRef.id);
  for (const status of errorStatuses(operation)) {
    const override = operation.problemSchemas?.[status as keyof typeof operation.problemSchemas];
    const ref = override === undefined ? problemRef : componentRef(override, `${where} ${status}`);
    responseRoots.add(ref.id);
    const entry: Json = {
      description: ERROR_DESCRIPTIONS[status] ?? 'Error',
      content: problemContent(ref.$ref),
    };
    if (status === 429) {
      entry['headers'] = {
        'Retry-After': { description: 'Seconds to wait', schema: { type: 'integer', minimum: 0 } },
      };
    }
    responses[String(status)] = entry;
  }
  responses['default'] = {
    description: 'Unexpected error',
    content: problemContent(problemRef.$ref),
  };
  result['responses'] = responses;

  if (operation.access.kind !== 'public') result['x-capability'] = operation.access.capability;
  if (operation.access.kind === 'session') {
    result['x-audience'] = operation.access.audience ?? 'staff';
  }
  if (operation.servedBy !== undefined) result['x-served-by'] = operation.servedBy;
  const listed = publicOperations.find(
    (entry) => entry.method === operation.method && entry.path === operation.path,
  );
  if (listed !== undefined) result['x-protection'] = listed.protection;
  return result;
}

/**
 * Builds the OpenAPI 3.1 document from the contract. Pure: no file writes, same output for the
 * same contract. Throws, naming the operation, when the contract breaks a rule that the spec lint
 * cannot see (unnamed body schemas, duplicate IDs, stale public list entries).
 */
export function buildOpenApiDocument(): Record<string, unknown> {
  assertContractShape();
  const requestRoots = new Set<string>();
  const responseRoots = new Set<string>();

  const byPath = new Map<string, OperationDefinition[]>();
  for (const operation of contractOperations) {
    byPath.set(operation.path, [...(byPath.get(operation.path) ?? []), operation]);
  }
  const paths: Json = {};
  for (const path of [...byPath.keys()].sort()) {
    const item: Json = {};
    const sameMethods = byPath.get(path) ?? [];
    for (const method of METHOD_ORDER) {
      const operation = sameMethods.find((candidate) => candidate.method.toLowerCase() === method);
      if (operation !== undefined)
        item[method] = operationObject(operation, requestRoots, responseRoots);
    }
    paths[path] = item;
  }

  const tags = [...new Set(contractOperations.map((operation) => operation.tag))]
    .sort()
    .map((name) => ({ name }));

  return {
    openapi: OPENAPI_VERSION,
    info: {
      title: 'Helpdesk API',
      version: '1.0.0',
      description:
        'Generated from the Zod contract in packages/api-spec (ADR 0008); do not edit by hand. ' +
        'Conventions: PRD section 15. Every response carries RateLimit-Limit, ' +
        'RateLimit-Remaining and RateLimit-Reset; a 429 also carries Retry-After.',
    },
    servers: [
      {
        url: 'https://{subdomain}.{domain}/api/v1',
        description:
          'The workspace API. {subdomain} is the workspace and {domain} the product domain; ' +
          'the tenant comes from the host',
        variables: SERVER_VARIABLES,
      },
    ],
    tags,
    paths,
    components: {
      schemas: buildComponents(requestRoots, responseRoots),
      securitySchemes: {
        session: {
          type: 'apiKey',
          in: 'cookie',
          name: 'helpdesk.session_token',
          description:
            'HTTP-only session cookie set by sign-in (Better Auth, ADR 0005). Served as ' +
            '__Secure-helpdesk.session_token over HTTPS.',
        },
        csrf: {
          type: 'apiKey',
          in: 'header',
          name: 'X-CSRF-Token',
          description: 'Double-submit CSRF token, required with the session on unsafe methods',
        },
        visitor_token: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description:
            'The chat widget visitor JWT: `credentials.visitor_jwt` from POST /widget/sessions ' +
            'or POST /chat/sessions, valid until `visitor_jwt_expires_at`',
        },
      },
    },
  };
}
