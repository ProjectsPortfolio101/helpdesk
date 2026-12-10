// Writes the typed API client from the OpenAPI document. ARCH-02a, ADR 0008 section 7.
// One self-contained file: the types of every component and operation, an operation table, and a
// small fetch wrapper. It imports nothing, uses no DOM or Node types (the caller passes `fetch`),
// and has no Zod at runtime, so the widget can use it within its 60 KB budget.
import { docComment, propertyKey, schemaToTs } from './json-schema-to-ts.ts';

type Json = Record<string, unknown>;

const COMPONENT_PREFIX = '#/components/schemas/';
const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function refName(ref: string): string {
  if (!ref.startsWith(COMPONENT_PREFIX)) {
    throw new Error(
      `Client generator: only ${COMPONENT_PREFIX}<Name> references are supported: ${ref}`,
    );
  }
  return ref.slice(COMPONENT_PREFIX.length);
}

interface ClientOperation {
  id: string;
  method: string;
  path: string;
  base: 'api' | 'root' | 'apex';
  csrf: boolean;
  /** True when the 200 answer is Server-Sent Events (ADR 0008 section 12). */
  stream: boolean;
  summary: string;
  input: string;
  output: string;
}

/** The server an operation runs on, from its `servers` override (see the document builder). */
function baseOf(operation: Json): ClientOperation['base'] {
  const servers = operation['servers'];
  if (!Array.isArray(servers) || !isObject(servers[0])) return 'api';
  const url = String(servers[0]['url']);
  return url.includes('{subdomain}') ? 'root' : 'apex';
}

/** The `{ name: type }` literal for one parameter location, and whether any is required. */
function parameterGroup(
  parameters: Json[],
  location: string,
): { type: string; required: boolean } | undefined {
  const group = parameters.filter((parameter) => parameter['in'] === location);
  if (group.length === 0) return undefined;
  const lines = group.map((parameter) => {
    const name = String(parameter['name']);
    const optional = parameter['required'] === true ? '' : '?';
    const type = location === 'path' ? 'string | number' : schemaToTs(parameter['schema'], refName);
    return `${docComment(parameter['description'])}${propertyKey(name)}${optional}: ${type};`;
  });
  return { type: `{\n${lines.join('\n')}\n}`, required: group.some((p) => p['required'] === true) };
}

function describeOperation(
  id: string,
  method: string,
  path: string,
  operation: Json,
): ClientOperation {
  const parameters = (Array.isArray(operation['parameters']) ? operation['parameters'] : []).filter(
    isObject,
  );
  const fields: string[] = [];
  const groups: Array<[string, string]> = [
    ['params', 'path'],
    ['query', 'query'],
    ['headers', 'header'],
  ];
  for (const [field, location] of groups) {
    const group = parameterGroup(parameters, location);
    if (group !== undefined) fields.push(`${field}${group.required ? '' : '?'}: ${group.type};`);
  }
  const body = operation['requestBody'];
  if (isObject(body)) {
    const content = isObject(body['content']) ? body['content'] : {};
    const media = content['application/json'];
    const type = isObject(media) ? schemaToTs(media['schema'], refName) : 'unknown';
    fields.push(`body${body['required'] === true ? '' : '?'}: ${type};`);
  }

  const outputs: string[] = [];
  let stream = false;
  const responses = isObject(operation['responses']) ? operation['responses'] : {};
  for (const [status, response] of Object.entries(responses)) {
    if (!/^2\d\d$/.test(status) || !isObject(response)) continue;
    const content = isObject(response['content']) ? response['content'] : undefined;
    const events = content?.['text/event-stream'];
    if (isObject(events)) {
      // A stream: the method resolves to an async iterator of the events in `x-event-schema`.
      stream = true;
      outputs.push(`ApiEventStream<${schemaToTs(events['x-event-schema'], refName)}>`);
      continue;
    }
    const media = content?.['application/json'];
    outputs.push(isObject(media) ? schemaToTs(media['schema'], refName) : 'undefined');
  }
  const security = Array.isArray(operation['security']) ? operation['security'] : [];
  return {
    id,
    method: method.toUpperCase(),
    path,
    base: baseOf(operation),
    csrf: security.some((requirement) => isObject(requirement) && 'csrf' in requirement),
    stream,
    summary: typeof operation['summary'] === 'string' ? operation['summary'] : id,
    input: fields.length === 0 ? 'Record<never, never>' : `{\n${fields.join('\n')}\n}`,
    output: outputs.length === 0 ? 'undefined' : [...new Set(outputs)].join(' | '),
  };
}

/** The runtime part of the client. Static text: it is the same for every contract. */
const RUNTIME = `
/** The subset of a WHATWG stream reader the client uses for stream operations. */
export interface StreamReaderLike {
  read(): Promise<{ done: boolean; value?: Uint8Array | undefined }>;
  cancel(): Promise<void>;
}

/** The subset of the WHATWG Response the client reads. \`globalThis.fetch\` satisfies it. */
export interface FetchResponseLike {
  readonly status: number;
  readonly headers: { get(name: string): string | null };
  text(): Promise<string>;
  /** The byte stream. Read only by stream operations (Server-Sent Events). */
  readonly body?: { getReader(): StreamReaderLike } | null;
}

/** The request options the client passes to fetch. */
export interface FetchInitLike {
  method: string;
  headers: Record<string, string>;
  body?: string;
  credentials: 'include';
}

/** A fetch function: pass \`globalThis.fetch\` in browsers and Node. */
export type FetchLike = (url: string, init: FetchInitLike) => Promise<FetchResponseLike>;

/** How the client reaches the API. */
export interface ApiClientOptions {
  /** The workspace API, for example \`https://acme.example.com/api/v1\`. */
  baseUrl: string;
  /** The workspace host root for health checks; defaults to baseUrl without \`/api/v1\`. */
  rootUrl?: string;
  /** The apex API for workspace signup, for example \`https://example.com/api/v1\`. */
  apexUrl?: string;
  fetch: FetchLike;
  /** Extra headers on every request, for example the widget's \`Authorization: Bearer <visitor JWT>\`. */
  headers?: () => Record<string, string>;
  /** The CSRF token sent on unsafe requests that use the session cookie. */
  csrfToken?: () => string | undefined;
}

/**
 * The events of a stream operation, in order. Use \`for await (const event of result.data)\`;
 * leaving the loop early closes the connection. The stream ends after the last event.
 */
export type ApiEventStream<T> = AsyncGenerator<T, void, undefined>;

/** A successful response. */
export interface ApiResult<T> {
  status: number;
  data: T;
  /** The ETag header, to send back as If-Match. */
  etag: string | null;
}

/**
 * Thrown for every 4xx and 5xx answer. \`status\` is always set; \`problem\` is the RFC 9457 body,
 * or undefined when the body is empty or not a JSON object (an HTML 502 from a proxy).
 */
export class ApiProblemError extends Error {
  readonly status: number;
  readonly problem: Problem | undefined;

  constructor(status: number, problem: Problem | undefined) {
    super(problem?.title ?? \`HTTP \${status}\`);
    this.name = 'ApiProblemError';
    this.status = status;
    this.problem = problem;
  }
}

/** One method per operation. Operations without required input take an optional argument. */
export type ApiClient = {
  [K in OperationId]: Record<never, never> extends OperationInputs[K]
    ? (input?: OperationInputs[K]) => Promise<ApiResult<OperationOutputs[K]>>
    : (input: OperationInputs[K]) => Promise<ApiResult<OperationOutputs[K]>>;
};

interface RawInput {
  params?: Record<string, unknown>;
  query?: Record<string, unknown>;
  headers?: Record<string, unknown>;
  body?: unknown;
}

/** A parameter value as text: strings as they are, lists comma-separated, the rest as JSON. */
function toText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(toText).join(',');
  return JSON.stringify(value);
}

function serverFor(options: ApiClientOptions, base: 'api' | 'root' | 'apex'): string {
  if (base === 'api') return options.baseUrl;
  if (base === 'root') return options.rootUrl ?? options.baseUrl.replace(/\\/api\\/v1\\/?$/, '');
  if (options.apexUrl === undefined) throw new Error('This operation needs apexUrl in the client options');
  return options.apexUrl;
}

interface TextDecoderLike {
  decode(input?: Uint8Array, options?: { stream?: boolean }): string;
}

/**
 * Reads a Server-Sent Events body and yields the JSON object of each event's \`data:\` line.
 * Blocks without data (keep-alive comments) are skipped. An error after the stream started
 * arrives as an event, not as an exception (ADR 0008 section 12).
 */
async function* readEvents(response: FetchResponseLike): AsyncGenerator<unknown, void, undefined> {
  const reader = response.body?.getReader();
  if (reader === undefined) {
    throw new Error('This operation streams: pass a fetch whose response has a readable body');
  }
  // TextDecoder exists in every browser and in Node; it is reached through globalThis so this
  // file needs neither DOM nor Node type definitions.
  const decoder = new (globalThis as unknown as { TextDecoder: new () => TextDecoderLike }).TextDecoder();
  let buffer = '';
  try {
    for (;;) {
      const chunk = await reader.read();
      buffer += chunk.done ? decoder.decode() : decoder.decode(chunk.value, { stream: true });
      let end = buffer.indexOf('\\n\\n');
      while (end !== -1) {
        const block = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        const data = block
          .split('\\n')
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trimStart())
          .join('\\n');
        if (data !== '') yield JSON.parse(data) as unknown;
        end = buffer.indexOf('\\n\\n');
      }
      if (chunk.done) return;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

/**
 * The RFC 9457 body of an error answer. Undefined when the body is empty, is not JSON, or is JSON
 * but not an object: the caller then has only the status to branch on.
 */
function parseProblem(text: string): Problem | undefined {
  if (text === '') return undefined;
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Problem)
      : undefined;
  } catch {
    return undefined;
  }
}

async function send(options: ApiClientOptions, id: OperationId, input: RawInput): Promise<ApiResult<unknown>> {
  const operation = OPERATIONS[id];
  const path = operation.path.replace(/\\{([a-z_]+)\\}/g, (_match: string, name: string) =>
    encodeURIComponent(toText(input.params?.[name] ?? '')),
  );
  const query = Object.entries(input.query ?? {})
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => \`\${encodeURIComponent(key)}=\${encodeURIComponent(toText(value))}\`)
    .join('&');
  const url = \`\${serverFor(options, operation.base)}\${path}\${query === '' ? '' : \`?\${query}\`}\`;
  const headers: Record<string, string> = {
    accept: operation.stream
      ? 'text/event-stream, application/problem+json'
      : 'application/json, application/problem+json',
    ...options.headers?.(),
  };
  for (const [name, value] of Object.entries(input.headers ?? {})) {
    if (value !== undefined) headers[name] = toText(value);
  }
  if (operation.csrf) {
    const token = options.csrfToken?.();
    if (token !== undefined) headers['X-CSRF-Token'] = token;
  }
  const init: FetchInitLike = { method: operation.method, headers, credentials: 'include' };
  if (input.body !== undefined) {
    headers['content-type'] = 'application/json';
    init.body = JSON.stringify(input.body);
  }
  const response = await options.fetch(url, init);
  if (operation.stream && response.status < 400) {
    return { status: response.status, data: readEvents(response), etag: null };
  }
  const text = await response.text();
  // The status decides first: an error answer is never parsed as a success body, and a body that
  // is not a problem (an HTML 502 from a proxy, an empty 503) still becomes an ApiProblemError.
  if (response.status >= 400) throw new ApiProblemError(response.status, parseProblem(text));
  const data: unknown = text === '' ? undefined : JSON.parse(text);
  return { status: response.status, data, etag: response.headers.get('etag') };
}

/** Creates the client. Every method sends one request and throws ApiProblemError on 4xx and 5xx. */
export function createApiClient(options: ApiClientOptions): ApiClient {
  const client: Record<string, (input?: RawInput) => Promise<ApiResult<unknown>>> = {};
  for (const id of Object.keys(OPERATIONS) as OperationId[]) {
    client[id] = (input?: RawInput) => send(options, id, input ?? {});
  }
  return client as unknown as ApiClient;
}
`;

/** The full source of `src/client/api-client.ts` for `document` (unformatted; the CLI formats it). */
export function buildClientSource(document: Record<string, unknown>): string {
  const components =
    isObject(document['components']) && isObject(document['components']['schemas'])
      ? document['components']['schemas']
      : {};
  const paths = isObject(document['paths']) ? document['paths'] : {};

  const operations: ClientOperation[] = [];
  for (const [path, item] of Object.entries(paths)) {
    if (!isObject(item)) continue;
    for (const method of METHODS) {
      const operation = item[method];
      if (isObject(operation) && typeof operation['operationId'] === 'string') {
        operations.push(describeOperation(operation['operationId'], method, path, operation));
      }
    }
  }
  operations.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const out: string[] = [
    '// Generated by `pnpm --filter @helpdesk/api-spec generate` from the Zod contract (ADR 0008).',
    '// Do not edit: change packages/api-spec/src/schemas and run the generate command again.',
    '',
  ];
  for (const name of Object.keys(components).sort()) {
    const schema = components[name];
    const description = isObject(schema) ? schema['description'] : undefined;
    out.push(`${docComment(description)}export type ${name} = ${schemaToTs(schema, refName)};`, '');
  }
  out.push('/** Every operationId in the contract. */');
  out.push(
    `export type OperationId = ${operations.map((op) => JSON.stringify(op.id)).join(' | ')};`,
    '',
  );
  out.push('/** What each operation takes: path params, query, headers and body. */');
  out.push('export interface OperationInputs {');
  for (const op of operations) out.push(`${docComment(op.summary)}${op.id}: ${op.input};`);
  out.push('}', '');
  out.push('/** What each operation returns on success. */');
  out.push('export interface OperationOutputs {');
  for (const op of operations) out.push(`${op.id}: ${op.output};`);
  out.push('}', '');
  out.push('/** Method, path, server, CSRF need and stream flag of each operation. */');
  out.push('export const OPERATIONS = {');
  for (const op of operations) {
    out.push(
      `${op.id}: { method: ${JSON.stringify(op.method)}, path: ${JSON.stringify(op.path)}, base: ${JSON.stringify(op.base)}, csrf: ${op.csrf}, stream: ${op.stream} },`,
    );
  }
  out.push(
    "} as const satisfies Record<OperationId, { method: string; path: string; base: 'api' | 'root' | 'apex'; csrf: boolean; stream: boolean }>;",
  );
  out.push(RUNTIME);
  return out.join('\n');
}
