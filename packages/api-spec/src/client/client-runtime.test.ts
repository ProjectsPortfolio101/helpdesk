/**
 * @ARCH-02a The generated client's runtime (story #12, code review finding 3): `send()` with a
 * stubbed `fetch`. Every 4xx and 5xx answer must reach the caller as an `ApiProblemError`, even when
 * the body is not JSON (an HTML 502 from a proxy), so the agent app and widget can branch on status.
 * Reads the committed client; it never writes it.
 */
import { describe, expect, it } from 'vitest';
import {
  ApiProblemError,
  createApiClient,
  type FetchInitLike,
  type FetchLike,
  type FetchResponseLike,
} from '@helpdesk/api-spec/client';
import { guardCommittedFiles } from '../__fixtures__/committed-files-guard.fixture.ts';

guardCommittedFiles();

const TICKET_ID = '3f2b8c1e-5d4a-4e6b-9a7c-1d2e3f4a5b6c';

/** A stubbed fetch that answers once with `body` and records the request it saw. */
function stubFetch(
  status: number,
  body: string,
  headers: Record<string, string> = {},
): { fetch: FetchLike; calls: Array<{ url: string; init: FetchInitLike }> } {
  const calls: Array<{ url: string; init: FetchInitLike }> = [];
  const fetch: FetchLike = (url, init) => {
    calls.push({ url, init });
    const response: FetchResponseLike = {
      status,
      headers: { get: (name) => headers[name.toLowerCase()] ?? null },
      text: () => Promise.resolve(body),
    };
    return Promise.resolve(response);
  };
  return { fetch, calls };
}

describe('@ARCH-02a the generated client reports errors as ApiProblemError', () => {
  it('@ARCH-02a @unit an HTML 502 body becomes an ApiProblemError with the status and no problem', async () => {
    const { fetch } = stubFetch(502, '<html><body>Bad Gateway</body></html>');
    const client = createApiClient({ baseUrl: 'https://acme.example.com/api/v1', fetch });

    const error: unknown = await client.getTicket({ params: { id: TICKET_ID } }).catch((e) => e);

    expect(error).toBeInstanceOf(ApiProblemError);
    expect((error as ApiProblemError).status).toBe(502);
    expect((error as ApiProblemError).problem).toBeUndefined();
  });

  it('@ARCH-02a @unit an empty 503 body becomes an ApiProblemError', async () => {
    const { fetch } = stubFetch(503, '');
    const client = createApiClient({ baseUrl: 'https://acme.example.com/api/v1', fetch });

    const error: unknown = await client.getTicket({ params: { id: TICKET_ID } }).catch((e) => e);

    expect(error).toBeInstanceOf(ApiProblemError);
    expect((error as ApiProblemError).status).toBe(503);
  });

  it('@ARCH-02a @unit an RFC 9457 body is kept on the error', async () => {
    const problem = {
      type: 'https://example.com/problems/not-found',
      title: 'Not found',
      status: 404,
      detail: 'No such ticket.',
    };
    const { fetch } = stubFetch(404, JSON.stringify(problem));
    const client = createApiClient({ baseUrl: 'https://acme.example.com/api/v1', fetch });

    const error: unknown = await client.getTicket({ params: { id: TICKET_ID } }).catch((e) => e);

    expect(error).toBeInstanceOf(ApiProblemError);
    expect((error as ApiProblemError).status).toBe(404);
    expect((error as ApiProblemError).problem).toMatchObject({ title: 'Not found', status: 404 });
  });
});

describe('@ARCH-02a the generated client sends and reads requests as the contract says', () => {
  it('@ARCH-02a @unit a success returns the parsed body and the ETag, at the path with the ID filled in', async () => {
    const { fetch, calls } = stubFetch(200, JSON.stringify({ ticket: { id: TICKET_ID } }), {
      etag: '"7"',
    });
    const client = createApiClient({ baseUrl: 'https://acme.example.com/api/v1', fetch });

    const result = await client.getTicket({ params: { id: TICKET_ID } });

    expect(result.status).toBe(200);
    expect(result.etag).toBe('"7"');
    expect(result.data).toEqual({ ticket: { id: TICKET_ID } });
    expect(calls[0]?.url).toBe(`https://acme.example.com/api/v1/tickets/${TICKET_ID}`);
    expect(calls[0]?.init.method).toBe('GET');
  });

  it('@ARCH-02a @unit bracketed query names such as page[size] are percent-encoded', async () => {
    const { fetch, calls } = stubFetch(200, JSON.stringify({ tickets: [] }));
    const client = createApiClient({ baseUrl: 'https://acme.example.com/api/v1', fetch });

    await client.listTickets({ query: { 'page[size]': 25 } });

    expect(calls[0]?.url).toBe('https://acme.example.com/api/v1/tickets?page%5Bsize%5D=25');
  });
});
