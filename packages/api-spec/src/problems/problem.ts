// RFC 9457 problem details: the one error shape every operation returns (PRD section 15).
// ARCH-02a, ADR 0008 section 4. The Fastify error handler renders these; use cases throw
// `ProblemError`; the generated client parses them into `ApiProblemError`.
import { z } from 'zod';
import { named } from '../schemas/registry.ts';

/** Media type of every error body. */
export const PROBLEM_MEDIA_TYPE = 'application/problem+json';

/**
 * The problem types the API uses. The key is the stable code; `type` on the wire is
 * `urn:helpdesk:problem:<code>`. Clients branch on `type`, never on `title` or `detail`.
 * Add a type here (with its status and a fixed English title) before throwing it.
 */
export const PROBLEM_TYPES = {
  validation_failed: { status: 400, title: 'The request is not valid' },
  unauthenticated: { status: 401, title: 'Sign in to continue' },
  forbidden: { status: 403, title: 'You do not have permission to do this' },
  not_found: { status: 404, title: 'Not found' },
  conflict: { status: 409, title: 'The record is in a state that does not allow this change' },
  idempotency_key_in_use: {
    status: 409,
    title: 'A request with this Idempotency-Key is still being processed',
  },
  gone: { status: 410, title: 'This is no longer available' },
  precondition_failed: {
    status: 412,
    title: 'This record changed. Review the latest and try again.',
  },
  payload_too_large: { status: 413, title: 'The request body is too large' },
  unsupported_media_type: { status: 415, title: 'Send the body as application/json' },
  unprocessable: { status: 422, title: 'The request breaks a business rule' },
  idempotency_key_reused: {
    status: 422,
    title: 'This Idempotency-Key was already used with a different request',
  },
  precondition_required: { status: 428, title: 'Send If-Match with the ETag you last read' },
  rate_limited: { status: 429, title: 'Too many requests. Try again later.' },
  // 429 like a rate limit (a quota is used up), but its own type: the wait is until next month,
  // and the agent app shows a different message from "Too many requests" (AI-01c).
  ai_limit_reached: { status: 429, title: 'AI limit reached for this month' },
  internal_error: { status: 500, title: 'Something went wrong on our side' },
  unavailable: { status: 503, title: 'The service is unavailable. Try again later.' },
} as const satisfies Record<string, { status: number; title: string }>;

/** A stable problem code, for example `validation_failed`. */
export type ProblemCode = keyof typeof PROBLEM_TYPES;

/** The wire value of `type` for a problem code. */
export function problemTypeUri(code: ProblemCode): string {
  return `urn:helpdesk:problem:${code}`;
}

/** One invalid field. `field` is the snake_case path, for example `comment.body_md` or `tags[2]`. */
export const ProblemFieldError = named(
  'ProblemFieldError',
  z.object({
    field: z
      .string()
      .describe('snake_case path of the field, for example comment.body_md or tags[2]'),
    code: z.string().describe('Machine-readable reason, for example invalid_type or too_big'),
    message: z.string().describe('English explanation for developers; never shown to end users'),
  }),
  'One invalid field in a request.',
);

/**
 * The shared problem schema (RFC 9457 plus `errors`). `errors` is always present and empty when no
 * single field is at fault. `detail` never echoes request values: it may name fields, not content.
 */
export const Problem = named(
  'Problem',
  z.object({
    type: z.string().describe('urn:helpdesk:problem:<code>; the identifier clients branch on'),
    title: z.string().describe('Fixed English summary of the type'),
    status: z.number().int().min(400).max(599),
    detail: z.string().describe('What went wrong with this request, without echoing its values'),
    instance: z.string().optional().describe('The request ID, for support'),
    errors: z.array(ProblemFieldError),
  }),
  'RFC 9457 problem details, used by every error response.',
);

/** The problem body as plain data. */
export type ProblemBody = z.output<typeof Problem>;
/** One field error as plain data. */
export type ProblemFieldErrorBody = z.output<typeof ProblemFieldError>;

/** Builds a problem body for `code`. */
export function problemBody(
  code: ProblemCode,
  detail: string,
  errors: readonly ProblemFieldErrorBody[] = [],
): ProblemBody {
  const { status, title } = PROBLEM_TYPES[code];
  return { type: problemTypeUri(code), title, status, detail, errors: [...errors] };
}

/**
 * The error a use case or handler throws to answer with a problem. The Fastify error handler
 * (`@helpdesk/api-spec/fastify/problem-error-handler`) renders it.
 *
 * `extensions` asks for extra members, such as the current `ticket` on a 412 (StaleTicketProblem).
 * It is a request, NOT the wire body (security review M3): the handler sends an extension only when
 * the operation declares a problem schema for that status (`problemSchemas`), and only the keys
 * that schema names. Without a declared schema every extension is dropped. So a row passed here as
 * the repository loaded it cannot leak a column the contract does not name. Never send
 * `extensions` yourself, and never log them: they may hold personal data.
 */
export class ProblemError extends Error {
  readonly code: ProblemCode;
  readonly status: number;
  readonly detail: string;
  readonly errors: readonly ProblemFieldErrorBody[];
  // A private field behind a getter, not a plain property: log serialisers and `{ ...error }` copy
  // an error's own enumerable properties, and these values must never reach a log line.
  readonly #extensions: Readonly<Record<string, unknown>>;

  constructor(
    code: ProblemCode,
    detail: string,
    options: {
      errors?: readonly ProblemFieldErrorBody[];
      extensions?: Record<string, unknown>;
      cause?: unknown;
    } = {},
  ) {
    super(detail, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = 'ProblemError';
    this.code = code;
    this.status = PROBLEM_TYPES[code].status;
    this.detail = detail;
    this.errors = options.errors ?? [];
    this.#extensions = options.extensions ?? {};
  }

  /** The extra members asked for. Unfiltered: only the error handler may read them. */
  get extensions(): Readonly<Record<string, unknown>> {
    return this.#extensions;
  }

  /**
   * The standard members only: `type`, `title`, `status`, `detail` and `errors`. The extensions
   * are deliberately not here, so nothing that sends `toBody()` can leak them.
   */
  toBody(): ProblemBody {
    return problemBody(this.code, this.detail, this.errors);
  }
}
