/**
 * Fixture OpenAPI 3.1 documents for the spec-lint tests (ARCH-02a, #12).
 * `cleanDocument()` obeys every convention; each entry of `brokenCases` is the clean document
 * with exactly ONE operation broken in exactly one way. Synthetic data only.
 */

/** A loose JSON object: the fixtures are plain OpenAPI data, deliberately not typed by the generator. */
export type Json = Record<string, unknown>;

const problemResponse = (description: string): Json => ({
  description,
  content: { 'application/problem+json': { schema: { $ref: '#/components/schemas/Problem' } } },
});

const errorResponses = (): Json => ({
  '400': problemResponse('Bad request'),
  '401': problemResponse('Unauthenticated'),
  '403': problemResponse('Forbidden'),
  default: problemResponse('Unexpected error'),
});

const session = [{ session: [] }];

const idempotencyKey: Json = {
  name: 'Idempotency-Key',
  in: 'header',
  required: false,
  schema: { type: 'string' },
};
const ifMatch: Json = {
  name: 'If-Match',
  in: 'header',
  required: true,
  schema: { type: 'string' },
};
const idParam: Json = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'string', format: 'uuid' },
};

const ticket: Json = {
  type: 'object',
  properties: {
    id: { type: 'string', format: 'uuid' },
    subject: { type: 'string' },
    requester_id: { type: 'string', format: 'uuid' },
  },
};

/** The conforming document: one list, one create, one ticket PATCH, all behind a session. */
export function cleanDocument(): Json {
  return {
    openapi: '3.1.0',
    info: { title: 'Fixture API', version: '1.0.0' },
    paths: {
      '/tickets': {
        get: {
          operationId: 'listTickets',
          security: session,
          parameters: [
            { name: 'page[size]', in: 'query', schema: { type: 'integer', maximum: 100 } },
            { name: 'page[after]', in: 'query', schema: { type: 'string' } },
          ],
          responses: {
            '200': {
              description: 'A page of tickets',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      tickets: { type: 'array', items: ticket },
                      meta: { type: 'object', properties: { has_more: { type: 'boolean' } } },
                      links: { type: 'object', properties: { next: { type: ['string', 'null'] } } },
                    },
                  },
                },
              },
            },
            ...errorResponses(),
          },
        },
        post: {
          operationId: 'createTicket',
          security: session,
          parameters: [idempotencyKey],
          requestBody: { required: true, content: { 'application/json': { schema: ticket } } },
          responses: { '201': { description: 'Created' }, ...errorResponses() },
        },
      },
      '/tickets/{id}': {
        patch: {
          operationId: 'updateTicket',
          security: session,
          parameters: [idParam, ifMatch, idempotencyKey],
          requestBody: { required: true, content: { 'application/json': { schema: ticket } } },
          responses: {
            '200': { description: 'Updated' },
            '412': problemResponse('Stale write'),
            ...errorResponses(),
          },
        },
      },
    },
    components: {
      securitySchemes: { session: { type: 'apiKey', in: 'cookie', name: 'session' } },
      schemas: {
        Problem: {
          type: 'object',
          properties: {
            type: { type: 'string' },
            title: { type: 'string' },
            status: { type: 'integer' },
            detail: { type: 'string' },
            errors: { type: 'array', items: { type: 'object' } },
          },
        },
      },
    },
  };
}

/** Deep-clones the clean document and lets `edit` break it. */
function broken(edit: (doc: Json) => void): Json {
  const doc = cleanDocument();
  edit(doc);
  return doc;
}

const op = (doc: Json, path: string, method: string): Json =>
  (doc['paths'] as Record<string, Json>)[path]?.[method] as Json;

/** One row of the "Conventions are enforced by lint" Examples table. */
export interface BrokenCase {
  /** The Examples row, verbatim. */
  breaks: string;
  /** The document with one broken operation. */
  document: Json;
  /** Method and path of the broken operation, for "naming the operation". */
  method: 'GET' | 'POST' | 'PATCH';
  path: string;
  operationId: string;
}

/** The five Examples rows of the "Conventions are enforced by lint" outline. */
export const brokenCases: BrokenCase[] = [
  {
    breaks: 'has no RFC 9457 error responses',
    method: 'POST',
    path: '/tickets',
    operationId: 'createTicket',
    document: broken((d) => {
      op(d, '/tickets', 'post')['responses'] = { '201': { description: 'Created' } };
    }),
  },
  {
    breaks: 'lists without cursor pagination',
    method: 'GET',
    path: '/tickets',
    operationId: 'listTickets',
    document: broken((d) => {
      op(d, '/tickets', 'get')['parameters'] = [
        { name: 'page', in: 'query', schema: { type: 'integer' } },
        { name: 'per_page', in: 'query', schema: { type: 'integer' } },
      ];
    }),
  },
  {
    breaks: 'is unsafe without an Idempotency-Key header',
    method: 'POST',
    path: '/tickets',
    operationId: 'createTicket',
    document: broken((d) => {
      op(d, '/tickets', 'post')['parameters'] = [];
    }),
  },
  {
    breaks: 'updates a ticket without If-Match',
    method: 'PATCH',
    path: '/tickets/{id}',
    operationId: 'updateTicket',
    document: broken((d) => {
      op(d, '/tickets/{id}', 'patch')['parameters'] = [idParam, idempotencyKey];
    }),
  },
  {
    breaks: 'has a property that is not snake_case',
    method: 'POST',
    path: '/tickets',
    operationId: 'createTicket',
    document: broken((d) => {
      op(d, '/tickets', 'post')['requestBody'] = {
        required: true,
        content: {
          'application/json': {
            schema: { type: 'object', properties: { requesterId: { type: 'string' } } },
          },
        },
      };
    }),
  },
];

/** An operation with no session requirement that is NOT on the named public list. */
export const unlistedPublicOperation = {
  method: 'GET' as const,
  path: '/fixture-unlisted-public',
  operationId: 'fixtureUnlistedPublic',
};

/** The clean document plus one operation that needs no session and is not on the public list. */
export function documentWithUnlistedPublicOperation(): Json {
  const doc = cleanDocument();
  (doc['paths'] as Record<string, Json>)[unlistedPublicOperation.path] = {
    get: {
      operationId: unlistedPublicOperation.operationId,
      security: [],
      responses: { '200': { description: 'OK' }, ...errorResponses() },
    },
  };
  return doc;
}

/**
 * The clean document plus `GET /fixture_events`, a Server-Sent Events operation behind a session.
 * `namesEvents` false leaves out `x-event-schema`, the one thing the `event-stream` rule checks;
 * `eventRef` points it at a component (default: one that exists).
 */
export function documentWithEventStream(
  options: { namesEvents?: boolean; eventRef?: string } = {},
): Json {
  const { namesEvents = true, eventRef = '#/components/schemas/FixtureEvent' } = options;
  const doc = cleanDocument();
  (doc['paths'] as Record<string, Json>)['/fixture_events'] = {
    get: {
      operationId: 'streamFixtureEvents',
      security: session,
      responses: {
        '200': {
          description: 'Server-Sent Events',
          content: {
            'text/event-stream': {
              schema: { type: 'string' },
              ...(namesEvents ? { 'x-event-schema': { $ref: eventRef } } : {}),
            },
          },
        },
        ...errorResponses(),
      },
    },
  };
  const schemas = (doc['components'] as Json)['schemas'] as Json;
  schemas['FixtureEvent'] = {
    type: 'object',
    properties: { type: { type: 'string' }, id: { type: 'string' } },
  };
  return doc;
}
