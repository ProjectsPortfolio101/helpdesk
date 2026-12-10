// Renders every error from a contract route as an RFC 9457 problem (PRD section 15).
// ARCH-02a, ADR 0008 sections 4 and 15. Validation failures become 400 with `errors[]` naming each
// field by its snake_case path; a missing If-Match becomes 428; a thrown ProblemError keeps its
// type; any other error is a 500 whose detail says nothing about the cause (the log has it).
//
// Error bodies are filtered like success bodies (security review M3). The handler sends a
// pre-serialised string, so Fastify's response serializer never sees it; the filter is here:
//   1. the operation declares a problem schema for the status (`problemSchemas`, for example
//      StaleTicketProblem on 412): the body is parsed with that schema and the PARSED data is sent,
//      so a key the schema does not name is dropped;
//   2. that parse fails: the generic 500 is sent and the breach is logged (field paths only);
//   3. no schema is declared: the body is parsed with the shared `Problem` schema, so only `type`,
//      `title`, `status`, `detail`, `instance` and `errors` leave, and every extension is dropped.
import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';
import type { z } from 'zod';
import {
  Problem,
  PROBLEM_MEDIA_TYPE,
  PROBLEM_TYPES,
  type ProblemBody,
  type ProblemCode,
  ProblemError,
  type ProblemFieldErrorBody,
  problemBody,
} from '../problems/problem.ts';
import type { OperationDefinition } from '../schemas/operation.ts';

/** One validation issue as fastify-type-provider-zod reports it. */
interface ValidationIssue {
  keyword: string;
  instancePath: string;
  message: string;
  params?: { keys?: unknown };
}

/**
 * Turns `/comment/body_md` or `/tags/2` into `comment.body_md` or `tags[2]`. Purely numeric
 * segments are array indexes: snake_case property names never start with a digit.
 */
export function fieldPath(instancePath: string, extraKey?: string): string {
  const segments = instancePath.split('/').filter((segment) => segment !== '');
  if (extraKey !== undefined) segments.push(extraKey);
  let path = '';
  for (const segment of segments) {
    if (/^\d+$/.test(segment)) path += `[${segment}]`;
    else path += path === '' ? segment : `.${segment}`;
  }
  return path;
}

/** The field errors of a validation failure. `unrecognized_keys` gives one error per extra key. */
export function fieldErrors(issues: readonly ValidationIssue[]): ProblemFieldErrorBody[] {
  const errors: ProblemFieldErrorBody[] = [];
  for (const issue of issues) {
    const keys = issue.params?.keys;
    if (issue.keyword === 'unrecognized_keys' && Array.isArray(keys)) {
      for (const key of keys) {
        errors.push({
          field: fieldPath(issue.instancePath, String(key)),
          code: 'unrecognized_key',
          message: 'This field is not part of the contract',
        });
      }
    } else {
      errors.push({
        field: fieldPath(issue.instancePath),
        code: issue.keyword,
        message: issue.message,
      });
    }
  }
  return errors;
}

/**
 * The standard problem members for any error thrown on a contract route: status, type, title,
 * detail and errors. Never the extensions of a ProblemError: `problemErrorHandler` adds those,
 * filtered by the operation's declared schema.
 */
export function toProblem(error: unknown): ProblemBody {
  if (error instanceof ProblemError) return error.toBody();

  if (hasZodFastifySchemaValidationErrors(error)) {
    const context = (error as { validationContext?: string }).validationContext;
    const errors = fieldErrors(error.validation as unknown as ValidationIssue[]);
    if (context === 'headers' && errors.length > 0 && errors.every((e) => e.field === 'if-match')) {
      const missing = errors.every((e) => e.code === 'invalid_type');
      if (missing) {
        return problemBody(
          'precondition_required',
          'Send If-Match with the ETag from your last read.',
          errors,
        );
      }
    }
    const where = context === 'querystring' ? 'query' : (context ?? 'request');
    const count = errors.length === 1 ? '1 field is' : `${errors.length} fields are`;
    return problemBody(
      'validation_failed',
      `${count} invalid in the ${where}; see errors.`,
      errors,
    );
  }

  const status = (error as Partial<FastifyError>).statusCode;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    const code = codeForStatus(status);
    return problemBody(code, PROBLEM_TYPES[code].title);
  }
  return internalError();
}

/** The generic 500: fixed text that says nothing about the cause. */
function internalError(): ProblemBody {
  return problemBody('internal_error', 'The request failed. Quote the instance ID to support.');
}

/** The first problem code with `status`; `validation_failed` for unmapped 4xx statuses. */
function codeForStatus(status: number): ProblemCode {
  for (const [code, type] of Object.entries(PROBLEM_TYPES)) {
    if (type.status === status) return code as ProblemCode;
  }
  return 'validation_failed';
}

/** The schema an operation declares for the problem body of `status`, if any. */
function declaredProblemSchema(
  operation: OperationDefinition | undefined,
  status: number,
): z.ZodType | undefined {
  const schemas: { readonly [status: number]: z.ZodType | undefined } | undefined =
    operation?.problemSchemas;
  return schemas?.[status];
}

/**
 * The Fastify error handler `registerContract` installs on contract routes.
 * What it sends is always the output of a schema parse (the three cases at the top of this file),
 * never the object the error carried: a Zod object drops the keys it does not name, at every
 * depth. A declared problem schema must therefore be built from stripping `z.object`s (as
 * `Problem` and `Ticket` are), never from `z.looseObject`. The generator enforces it: a loose
 * object anywhere in a declared problem schema fails the build (`looseObjectPaths`, security
 * review N5).
 */
export function problemErrorHandler(
  error: FastifyError,
  request: FastifyRequest,
  reply: FastifyReply,
): FastifyReply {
  const operation = request.routeOptions.config.contractOperation;
  const problem = toProblem(error);
  const declared = declaredProblemSchema(operation, problem.status);

  // Extensions go first, so they can never replace a standard member such as `status`.
  const candidate: Record<string, unknown> = {
    ...(error instanceof ProblemError ? error.extensions : {}),
    ...problem,
    instance: request.id,
  };
  const parsed = (declared ?? Problem).safeParse(candidate);

  let status = problem.status;
  let body: unknown;
  if (parsed.success) {
    body = parsed.data;
    if (status >= 500) request.log.error({ err: error }, 'contract route failed');
  } else {
    // The handler asked for a body its operation does not allow (for example a 412 without the
    // whole ticket). None of it is sent. The log names the fields at fault, never their values.
    const generic = internalError();
    status = generic.status;
    body = { ...generic, instance: request.id };
    request.log.error(
      {
        err: error,
        operation_id: operation?.operationId,
        problem_status: problem.status,
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          code: issue.code,
        })),
      },
      'problem body breaks its declared schema; sent the generic 500 instead',
    );
  }
  return reply.status(status).type(PROBLEM_MEDIA_TYPE).send(JSON.stringify(body));
}

/**
 * Answers an unknown route with a 404 problem. `registerContract` does not install it (Fastify
 * allows one not-found handler per prefix); apps/api's `errors` plugin installs it once.
 */
export function problemNotFoundHandler(request: FastifyRequest, reply: FastifyReply): FastifyReply {
  const body = { ...problemBody('not_found', 'No such resource.'), instance: request.id };
  return reply.status(404).type(PROBLEM_MEDIA_TYPE).send(JSON.stringify(body));
}
