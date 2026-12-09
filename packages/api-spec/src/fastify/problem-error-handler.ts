// Renders every error from a contract route as an RFC 9457 problem (PRD section 15).
// ARCH-02a, ADR 0008 section 4. Validation failures become 400 with `errors[]` naming each field by
// its snake_case path; a missing If-Match becomes 428; a thrown ProblemError keeps its type; any
// other error is a 500 whose detail says nothing about the cause (the log has it).
import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';
import {
  PROBLEM_MEDIA_TYPE,
  PROBLEM_TYPES,
  type ProblemBody,
  type ProblemCode,
  ProblemError,
  type ProblemFieldErrorBody,
  problemBody,
} from '../problems/problem.ts';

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

/** The status, problem code and body for any error thrown on a contract route. */
export function toProblem(error: unknown): ProblemBody & Record<string, unknown> {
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
  return problemBody('internal_error', 'The request failed. Quote the instance ID to support.');
}

/** The first problem code with `status`; `validation_failed` for unmapped 4xx statuses. */
function codeForStatus(status: number): ProblemCode {
  for (const [code, type] of Object.entries(PROBLEM_TYPES)) {
    if (type.status === status) return code as ProblemCode;
  }
  return 'validation_failed';
}

/** The Fastify error handler `registerContract` installs on contract routes. */
export function problemErrorHandler(
  error: FastifyError,
  request: FastifyRequest,
  reply: FastifyReply,
): FastifyReply {
  const body = { ...toProblem(error), instance: request.id };
  if (body.status >= 500) request.log.error({ err: error }, 'contract route failed');
  return reply.status(body.status).type(PROBLEM_MEDIA_TYPE).send(JSON.stringify(body));
}

/**
 * Answers an unknown route with a 404 problem. `registerContract` does not install it (Fastify
 * allows one not-found handler per prefix); apps/api's `errors` plugin installs it once.
 */
export function problemNotFoundHandler(request: FastifyRequest, reply: FastifyReply): FastifyReply {
  const body = { ...problemBody('not_found', 'No such resource.'), instance: request.id };
  return reply.status(404).type(PROBLEM_MEDIA_TYPE).send(JSON.stringify(body));
}
