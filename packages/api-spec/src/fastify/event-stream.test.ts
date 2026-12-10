/**
 * @ARCH-02a Server-Sent Events are checked by the contract schema (story #12, ADR 0008 section 12):
 * `formatServerSentEvent` writes the wire text of one event, drops a field the schema does not
 * know, and refuses an event that does not fit.
 */
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { formatServerSentEvent } from '@helpdesk/api-spec/fastify/event-stream';
import { guardCommittedFiles } from '../__fixtures__/committed-files-guard.fixture.ts';

guardCommittedFiles();

const FixtureEvent = z.discriminatedUnion('type', [
  z.object({ type: z.literal('message.created'), id: z.string(), position: z.number() }),
  z.object({ type: z.literal('chat.ended'), id: z.string() }),
]);

describe('@ARCH-02a formatServerSentEvent', () => {
  it('@ARCH-02a @unit writes event, one data line with the JSON, and a blank line', () => {
    const text = formatServerSentEvent(FixtureEvent, {
      type: 'message.created',
      id: 'm1',
      position: 3,
    });
    expect(text).toBe(
      'event: message.created\n' +
        'data: {"type":"message.created","id":"m1","position":3}\n' +
        '\n',
    );
  });

  it('@ARCH-02a @unit drops a field outside the schema, so it never reaches the wire', () => {
    const text = formatServerSentEvent(FixtureEvent, {
      type: 'chat.ended',
      id: 'c1',
      agent_email: 'private@example.com',
    } as never);
    expect(text).toBe('event: chat.ended\ndata: {"type":"chat.ended","id":"c1"}\n\n');
    expect(text).not.toContain('private@example.com');
  });

  it('@ARCH-02a @unit throws for an event that does not fit the schema', () => {
    expect(() => formatServerSentEvent(FixtureEvent, { type: 'chat.ended' } as never)).toThrow();
    expect(() =>
      formatServerSentEvent(FixtureEvent, { type: 'unknown', id: 'x' } as never),
    ).toThrow();
  });
});
