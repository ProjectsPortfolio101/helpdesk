// How an operation is declared. One `defineOperation` call is one HTTP operation: the generator
// turns it into openapi.json, and `registerContract` turns it into a Fastify route.
// ARCH-02a, ADR 0008 section 2.
import type { z } from 'zod';
import type { Capability } from './capabilities.ts';

/** HTTP methods the API uses. POST, PUT, PATCH and DELETE are "unsafe" (Idempotency-Key). */
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** Success statuses an operation may declare. */
export type SuccessStatus = 200 | 201 | 202 | 204;

/**
 * Error statuses an operation declares beyond the standard set. The generator always adds 400,
 * 429 and `default`; 401 and 403 unless the operation is public; 404 when its path has a
 * parameter; 409 and 422 on unsafe operations that honour Idempotency-Key (not public, not served
 * by Better Auth).
 */
export type ExtraErrorStatus = 401 | 403 | 404 | 409 | 410 | 412 | 413 | 415 | 422 | 428 | 503;

/**
 * Who a session operation is for (ADR 0008 section 5).
 * - `staff` (the default): agents, admins and owners. An end user (a customer) gets 403 before the
 *   capability is even looked at, because customers hold capabilities with the same names
 *   (`ticket.read` "Own", `user.read` "Self") and must never reach staff screens through them.
 * - `all`: every signed-in person, customers included. Allowed only with a capability the PRD
 *   section 17 matrix gives end users (`END_USER_CAPABILITIES`); the generator refuses any other.
 */
export type Audience = 'staff' | 'all';

/**
 * Who may call the operation. An operation has exactly ONE kind: the auth hook never has to
 * choose between two credentials (ADR 0008 section 5).
 * - `session`: the session cookie plus the capability from PRD section 17. Unsafe methods also
 *   need the CSRF header. `audience` says whether customers may call it (default: staff only).
 * - `visitor_token`: the chat widget's visitor JWT, plus the end-user capability. Only for paths
 *   under `/chat/sessions`; the token is bound to one chat and the path names that chat.
 * - `public`: no credential. Allowed only for operations on the named public list
 *   (`src/public-operations/public-operations.ts`); the spec lint fails anything else.
 *   `session: 'optional'` means the handler also reads a valid session cookie when one is sent,
 *   to widen what is returned (help centre sections for signed-in customers or agents). Without
 *   it a public operation never reads the session cookie.
 */
export type Access =
  | { readonly kind: 'session'; readonly capability: Capability; readonly audience?: Audience }
  | { readonly kind: 'visitor_token'; readonly capability: Capability }
  | { readonly kind: 'public'; readonly session?: 'optional' };

/** Which server an operation is mounted on. */
export type OperationBase =
  /** `https://<subdomain>.<domain>/api/v1`: the tenant API (the default). */
  | 'api'
  /** `https://<subdomain>.<domain>`: health checks, outside `/api/v1`. */
  | 'root'
  /** `https://<domain>/api/v1`: before a workspace exists (workspace signup). */
  | 'apex';

/**
 * The media type of a success response.
 * - `application/json` (the default): one JSON body that fits `schema`.
 * - `text/event-stream`: Server-Sent Events (ADR 0008 section 12). `schema` is then the named
 *   union of the events, told apart by `type`; each event is sent as `event: <type>` and one
 *   `data:` line holding that JSON object. Only status 200, and only one such response.
 */
export type SuccessMediaType = 'application/json' | 'text/event-stream';

/** One success response. */
export interface SuccessResponse {
  readonly description: string;
  /** A named schema (see `named`). Omit for 202 or 204 with no body. */
  readonly schema?: z.ZodType;
  /** Defaults to `application/json`. */
  readonly mediaType?: SuccessMediaType;
  /** True when the response carries the record's `ETag` header (used with If-Match). */
  readonly etag?: boolean;
}

/** Everything the contract says about one operation. */
export interface OperationDefinition {
  /** camelCase, `<verb><Noun>`, unique; it is the client method name and the handler key. */
  readonly operationId: string;
  readonly method: HttpMethod;
  /** OpenAPI path with `{param}` placeholders, relative to the base; snake_case segments. */
  readonly path: `/${string}`;
  /** Defaults to `api`. */
  readonly base?: OperationBase;
  /** The resource group, for example `Tickets`. */
  readonly tag: string;
  readonly summary: string;
  readonly description?: string;
  readonly access: Access;
  /** Set for sign-in, signup and password reset: apps/api/src/auth serves them through Better Auth. */
  readonly servedBy?: 'better-auth';
  /** Path parameters; keys match the `{param}` names. */
  readonly params?: z.ZodObject;
  /** Query parameters. Lists use `listQuery(...)`. */
  readonly query?: z.ZodObject;
  /** Header parameters, lower-case keys; use `unsafeHeaders` or `ifMatchHeaders`. */
  readonly headers?: z.ZodObject;
  /** The JSON request body: a named, strict schema. */
  readonly body?: z.ZodType;
  readonly responses: { readonly [S in SuccessStatus]?: SuccessResponse };
  /** Error statuses beyond the standard set. */
  readonly errors?: readonly ExtraErrorStatus[];
  /**
   * A named schema extending Problem for one error status (for example 412 with the ticket). The
   * error handler sends only what it parses, so no object in it may accept unknown keys: the
   * generator refuses `z.looseObject`, `.passthrough()` and `.catchall()` at any depth, also
   * inside an intersection (ADR 0008 section 15 rule 19).
   */
  readonly problemSchemas?: { readonly [S in ExtraErrorStatus]?: z.ZodType };
}

/**
 * Declares an operation. Returns its argument unchanged, typed exactly (`const`), so
 * `registerContract` can type each handler from the operation's own schemas.
 */
export function defineOperation<const D extends OperationDefinition>(definition: D): D {
  return definition;
}
