/**
 * @ARCH-02a Webhook extra headers are constrained at the request schema (story #12, security
 * review L7): no control character in a value (a header-injection and delivery-time crash risk),
 * no duplicate name (compared case-insensitively), and no header the delivery job or the proxy
 * chain owns. The admin gets a 400 at save time instead of a Node error at delivery time.
 */
import { describe, expect, it } from 'vitest';
import {
  CreateWebhookRequest,
  UpdateWebhookRequest,
} from '@helpdesk/api-spec/schemas/webhooks.schema';
import { guardCommittedFiles } from '../__fixtures__/committed-files-guard.fixture.ts';

guardCommittedFiles();

type Header = { name: string; value: string };
const create = (headers: Header[]): boolean =>
  CreateWebhookRequest.safeParse({
    url: 'https://hooks.example.com/in',
    events: ['ticket.created'],
    headers,
  }).success;
const update = (headers: Header[]): boolean => UpdateWebhookRequest.safeParse({ headers }).success;

describe('@ARCH-02a webhook header values refuse control characters', () => {
  it.each([
    ['CR', 'abc\rdef'],
    ['LF', 'abc\ndef'],
    ['CRLF injection', 'abc\r\nX-Injected: 1'],
    ['NUL', 'abc\u0000def'],
    ['DEL', 'abc\u007fdef'],
  ])('@ARCH-02a @unit refuses a value with %s (create and update)', (_label, value) => {
    expect(create([{ name: 'X-Api-Key', value }])).toBe(false);
    expect(update([{ name: 'X-Api-Key', value }])).toBe(false);
  });

  it('@ARCH-02a @unit still accepts a value of printable ASCII, spaces and a tab', () => {
    const value = 'Bearer abc.def-123 ~!@#$%^&*()\tend';
    expect(create([{ name: 'X-Receiver-Auth', value }])).toBe(true);
    expect(update([{ name: 'X-Receiver-Auth', value }])).toBe(true);
  });
});

describe('@ARCH-02a webhook header names are unique, case-insensitively', () => {
  it.each([
    ['same case', 'X-Api-Key', 'X-Api-Key'],
    ['different case', 'X-Api-Key', 'x-api-key'],
    ['upper against lower', 'X-API-KEY', 'x-api-key'],
  ])('@ARCH-02a @unit refuses a repeated name (%s), on create and update', (_label, a, b) => {
    const headers = [
      { name: a, value: 'one' },
      { name: b, value: 'two' },
    ];
    expect(create(headers)).toBe(false);
    expect(update(headers)).toBe(false);
  });

  it('@ARCH-02a @unit accepts two different names', () => {
    const headers = [
      { name: 'X-Api-Key', value: 'one' },
      { name: 'X-Api-Key-2', value: 'two' },
    ];
    expect(create(headers)).toBe(true);
    expect(update(headers)).toBe(true);
  });
});

describe('@ARCH-02a webhook header names the sender or the proxy chain owns are reserved', () => {
  // The first group is the existing pattern and must keep refusing; the rest is new (L7).
  it.each([
    'host',
    'content-length',
    'content-type',
    'transfer-encoding',
    'connection',
    'keep-alive',
    'upgrade',
    'te',
    'trailer',
    'expect',
    'user-agent',
    'proxy-authorization',
    'x-helpdesk-signature',
    'forwarded',
    'x-forwarded-for',
    'x-forwarded-host',
    'x-forwarded-proto',
    'x-real-ip',
    'content-encoding',
    'traceparent',
    'tracestate',
    'baggage',
    'Forwarded',
    'X-Forwarded-For',
    'X-Real-IP',
    'Content-Encoding',
    'TraceParent',
    'TraceState',
    'Baggage',
  ])('@ARCH-02a @unit refuses the name %s, on create and update', (name) => {
    expect(create([{ name, value: 'x' }])).toBe(false);
    expect(update([{ name, value: 'x' }])).toBe(false);
  });

  it.each(['x-forwarded', 'x-real-ip-token', 'x-trace-id', 'authorization', 'x-api-key'])(
    '@ARCH-02a @unit does not over-block the ordinary name %s',
    (name) => {
      expect(create([{ name, value: 'x' }])).toBe(true);
    },
  );
});
