/**
 * @ARCH-02a Security review round 2, N5 (ADR 0008 section 15 rule 19): `looseObjectPaths` finds an
 * object that accepts unknown keys wherever it sits in a declared problem schema, an intersection
 * included. Zod merges the output of both sides of an intersection, so a loose side sends unknown
 * keys to the client exactly like a loose root. `problem-schema-refusal.test.ts` proves the
 * generator refuses a loose root; this file proves the depth cases the ADR promises.
 */
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { guardCommittedFiles } from '../__fixtures__/committed-files-guard.fixture.ts';
import { Problem } from '../problems/problem.ts';
import { StaleTicketProblem } from '../schemas/tickets.schema.ts';
import { looseObjectPaths } from './loose-problem-schema.ts';

guardCommittedFiles();

describe('@ARCH-02a N5 looseObjectPaths', () => {
  it('@ARCH-02a @unit finds nothing in Problem and in StaleTicketProblem', () => {
    expect(looseObjectPaths(Problem, 'Problem')).toEqual([]);
    expect(looseObjectPaths(StaleTicketProblem, 'StaleTicketProblem')).toEqual([]);
  });

  it('@ARCH-02a @unit finds nothing in z.object and z.strictObject', () => {
    expect(looseObjectPaths(z.object({ id: z.string() }), 'Fixture')).toEqual([]);
    expect(looseObjectPaths(z.strictObject({ id: z.string() }), 'Fixture')).toEqual([]);
  });

  it('@ARCH-02a @unit finds a loose root, a passthrough root and a catchall root', () => {
    expect(looseObjectPaths(z.looseObject({ id: z.string() }), 'Fixture')).toEqual(['Fixture']);
    expect(looseObjectPaths(z.object({ id: z.string() }).passthrough(), 'Fixture')).toEqual([
      'Fixture',
    ]);
    expect(looseObjectPaths(z.object({ id: z.string() }).catchall(z.string()), 'Fixture')).toEqual([
      'Fixture',
    ]);
  });

  it('@ARCH-02a @unit finds a loose object on either side of an intersection', () => {
    const looseRight = z.intersection(Problem, z.looseObject({ ticket: z.string() }));
    const looseLeft = z.intersection(z.looseObject({ ticket: z.string() }), Problem);

    expect(looseObjectPaths(looseRight, 'Fixture')).toEqual(['Fixture.right']);
    expect(looseObjectPaths(looseLeft, 'Fixture')).toEqual(['Fixture.left']);
    // Why it matters: the parse output of an intersection keeps the unknown key of a loose side.
    const sent = z
      .intersection(z.object({ title: z.string() }), z.looseObject({ ticket: z.string() }))
      .parse({ title: 'Conflict', ticket: 'T-1', leaked_column: 'secret' });
    expect(sent).toHaveProperty('leaked_column');
  });

  it('@ARCH-02a @unit finds a loose object in a field nested inside an intersection', () => {
    const schema = z.intersection(
      Problem,
      z.object({ ticket: z.looseObject({ id: z.string() }).optional() }),
    );

    expect(looseObjectPaths(schema, 'Fixture')).toEqual(['Fixture.right.ticket.innerType']);
  });

  it('@ARCH-02a @unit finds a loose object in an array element and in a union option', () => {
    const inArray = z.object({ items: z.array(z.looseObject({ id: z.string() })) });
    const inUnion = z.union([z.object({ id: z.string() }), z.looseObject({ id: z.string() })]);

    expect(looseObjectPaths(inArray, 'Fixture')).toEqual(['Fixture.items.element']);
    expect(looseObjectPaths(inUnion, 'Fixture')).toEqual(['Fixture.options[1]']);
  });
});
