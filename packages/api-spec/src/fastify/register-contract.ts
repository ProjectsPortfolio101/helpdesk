// The Fastify adapter: turns contract operations into Fastify routes. ARCH-02a, ADR 0008 section 1.
// A route registered here takes its method, path and schemas from the contract, so the document
// clients read and the validation the server runs cannot disagree. apps/api never writes
// `app.get('/tickets', ...)` by hand: it passes one handler per operationId.
// Type provider: fastify-type-provider-zod (its Zod validator and serializer compilers).
import type { FastifyInstance, FastifyReply, FastifyRequest, HTTPMethods } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import type { z } from 'zod';
import type { OperationDefinition, SuccessStatus } from '../schemas/operation.ts';
import { type ContractOperation, type OperationId, operations } from '../schemas/operations.ts';
import { problemErrorHandler } from './problem-error-handler.ts';

declare module 'fastify' {
  interface FastifyContextConfig {
    /**
     * The contract operation this route serves. Set on every route `registerContract` adds, so
     * hooks in apps/api (auth, capability, CSRF, rate limit, Idempotency-Key, If-Match) read
     * `request.routeOptions.config.contractOperation` instead of repeating the contract.
     */
    contractOperation?: OperationDefinition;
  }
}

/** The contract operation with this operationId. */
export type OperationById<Id extends OperationId> = Extract<
  ContractOperation,
  { readonly operationId: Id }
>;

/** The parsed value of one request part, or `unknown` when the operation does not declare it. */
type Part<Operation, Key extends string> = Operation extends {
  readonly [K in Key]: infer Schema extends z.ZodType;
}
  ? z.output<Schema>
  : unknown;

/** The Fastify request of an operation, typed from its own schemas, after validation. */
export type ContractRequest<Id extends OperationId> = FastifyRequest<{
  Params: Part<OperationById<Id>, 'params'>;
  Querystring: Part<OperationById<Id>, 'query'>;
  Headers: Part<OperationById<Id>, 'headers'>;
  Body: Part<OperationById<Id>, 'body'>;
}>;

/**
 * The bodies an operation may return on success (what the response schema accepts). A stream
 * operation (`text/event-stream`) returns no body: its handler writes events to `reply.raw` with
 * `formatServerSentEvent` and returns `reply` (see `./event-stream.ts`).
 */
export type ContractResponse<Id extends OperationId> = {
  [Status in keyof OperationById<Id>['responses']]: OperationById<Id>['responses'][Status] extends {
    readonly mediaType: 'text/event-stream';
  }
    ? never
    : OperationById<Id>['responses'][Status] extends {
          readonly schema: infer Schema extends z.ZodType;
        }
      ? z.input<Schema>
      : undefined;
}[keyof OperationById<Id>['responses']];

/**
 * A handler for one operation, fully typed. Annotate handlers in apps/api with this type:
 * `export const createTicketHandler: ContractHandler<'createTicket'> = async (request) => ...`.
 * Return the body; `registerContract` sets the status when the operation declares exactly one.
 */
export type ContractHandler<Id extends OperationId> = (
  request: ContractRequest<Id>,
  reply: FastifyReply,
) => ContractResponse<Id> | FastifyReply | Promise<ContractResponse<Id> | FastifyReply>;

/**
 * Handlers by operationId. `registerContract` accepts any return value here (the response schema
 * checks it at run time); `ContractHandler<Id>` is the strict type to write handlers against.
 */
export type ContractHandlers = {
  [Id in OperationId]?: (request: ContractRequest<Id>, reply: FastifyReply) => unknown;
};

/** Options for `registerContract`. */
export interface RegisterContractOptions {
  /**
   * Set false when the caller installs its own error handler (apps/api's `errors` plugin, which
   * wraps `problemErrorHandler` to add logging). Default: `problemErrorHandler` is installed.
   */
  errorHandler?: boolean;
}

const contractOperations: readonly OperationDefinition[] = operations;

/** `/tickets/{id}/comments` as Fastify writes it: `/tickets/:id/comments`. */
export function toFastifyPath(path: string): string {
  return path.replaceAll(/\{([a-z][a-z0-9_]*)\}/g, ':$1');
}

/** The Fastify route schema of an operation: the same Zod schemas the document is built from. */
function routeSchema(operation: OperationDefinition): Record<string, unknown> {
  const response: Record<string, z.ZodType> = {};
  for (const [status, success] of Object.entries(operation.responses)) {
    // A stream has no single body to serialise; each event is checked by formatServerSentEvent.
    if (success.mediaType === 'text/event-stream') continue;
    if (success.schema !== undefined) response[status] = success.schema;
  }
  return {
    ...(operation.params === undefined ? {} : { params: operation.params }),
    ...(operation.query === undefined ? {} : { querystring: operation.query }),
    ...(operation.headers === undefined ? {} : { headers: operation.headers }),
    ...(operation.body === undefined ? {} : { body: operation.body }),
    response,
  };
}

/**
 * Registers one route per handler, built from the contract operation with that operationId:
 * method, path, request schemas (params, query, headers, body) and success response schemas.
 * Installs the Zod validator and serializer on `app`, and the RFC 9457 error handler unless
 * `options.errorHandler` is false. A request that breaks a schema is answered 400 with a problem
 * naming each invalid field before the handler runs. A response that breaks its schema is a 500:
 * a field that is not in the contract never leaves the API. That holds for error bodies too:
 * `problemErrorHandler` parses each one with the operation's `problemSchemas` entry for the
 * status, or with the shared `Problem` schema, and sends only the parsed data (ADR 0008 section 15).
 * A caller that passes `errorHandler: false` must still end in `problemErrorHandler`.
 *
 * Paths are relative to the operation's base: register `api` operations inside a plugin with the
 * `/api/v1` prefix and `root` operations (health) on the root instance.
 *
 * Throws when a key is not an operationId of the contract or is registered twice.
 */
export function registerContract(
  app: FastifyInstance,
  handlers: ContractHandlers,
  options: RegisterContractOptions = {},
): Promise<void> {
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  if (options.errorHandler !== false) app.setErrorHandler(problemErrorHandler);

  for (const [operationId, handler] of Object.entries(handlers)) {
    const operation = contractOperations.find((candidate) => candidate.operationId === operationId);
    if (operation === undefined) {
      throw new Error(
        `registerContract: "${operationId}" is not an operationId in the contract ` +
          '(packages/api-spec/src/schemas/operations.ts).',
      );
    }
    const run = handler as (request: FastifyRequest, reply: FastifyReply) => unknown;
    const statuses = Object.keys(operation.responses).map(Number) as SuccessStatus[];
    const onlyStatus = statuses.length === 1 ? statuses[0] : undefined;

    app.route({
      method: operation.method satisfies HTTPMethods,
      url: toFastifyPath(operation.path),
      schema: routeSchema(operation),
      config: { contractOperation: operation },
      handler: async (request, reply) => {
        if (onlyStatus !== undefined) void reply.code(onlyStatus);
        return run(request, reply);
      },
    });
  }
  return Promise.resolve();
}
