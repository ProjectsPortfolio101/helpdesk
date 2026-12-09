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
export type ExtraErrorStatus = 401 | 404 | 409 | 412 | 413 | 415 | 422 | 428 | 503;

/**
 * Who may call the operation.
 * - `session`: the session cookie (agents, admins, owners and signed-in customers), plus the
 *   capability from PRD section 17. Unsafe methods also need the CSRF header.
 * - `visitor_token`: the widget's short-lived visitor JWT, plus the end-user capability.
 * - `public`: no credential. Allowed only for operations on the named public list
 *   (`src/public-operations/public-operations.ts`); the spec lint fails anything else.
 */
export type Access =
  | { readonly kind: 'session'; readonly capability: Capability }
  | { readonly kind: 'visitor_token'; readonly capability: Capability }
  | { readonly kind: 'public' };

/** Which server an operation is mounted on. */
export type OperationBase =
  /** `https://<subdomain>.<domain>/api/v1`: the tenant API (the default). */
  | 'api'
  /** `https://<subdomain>.<domain>`: health checks, outside `/api/v1`. */
  | 'root'
  /** `https://<domain>/api/v1`: before a workspace exists (workspace signup). */
  | 'apex';

/** One success response. */
export interface SuccessResponse {
  readonly description: string;
  /** A named schema (see `named`). Omit for 202 or 204 with no body. */
  readonly schema?: z.ZodType;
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
  /** A named schema extending Problem for one error status (for example 412 with the ticket). */
  readonly problemSchemas?: { readonly [S in ExtraErrorStatus]?: z.ZodType };
}

/**
 * Declares an operation. Returns its argument unchanged, typed exactly (`const`), so
 * `registerContract` can type each handler from the operation's own schemas.
 */
export function defineOperation<const D extends OperationDefinition>(definition: D): D {
  return definition;
}
