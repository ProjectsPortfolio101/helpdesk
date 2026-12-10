// Search across tickets, customers and organisations (PRD section 15, TKT-08). ARCH-02a, ADR 0008.
// One endpoint returns mixed results, each tagged with `result_type`; whether the screen groups
// them is a UI choice (open question 2 of #110). Every result respects the caller's ticket scope.
import { z } from 'zod';
import { listQuery, listResponse, Uuid } from './conventions.ts';
import { defineOperation } from './operation.ts';
import { named } from './registry.ts';
import { UserRole } from './sideloads.schema.ts';
import { TicketStatus } from './tickets.schema.ts';

/** A ticket found by search: enough to show a result row, not the whole record. */
export const TicketSearchResult = named(
  'TicketSearchResult',
  z.object({
    result_type: z.literal('ticket'),
    id: Uuid,
    number: z.number().int().min(1),
    subject: z.string(),
    status: TicketStatus,
  }),
  'A ticket in search results.',
);

/** A customer or agent found by search. */
export const UserSearchResult = named(
  'UserSearchResult',
  z.object({
    result_type: z.literal('user'),
    id: Uuid,
    name: z.string(),
    role: UserRole,
  }),
  'A user in search results.',
);

/** An organisation found by search. */
export const OrganizationSearchResult = named(
  'OrganizationSearchResult',
  z.object({
    result_type: z.literal('organization'),
    id: Uuid,
    name: z.string(),
  }),
  'An organisation in search results.',
);

/** One search hit; branch on `result_type`. */
export const SearchResult = named(
  'SearchResult',
  z.discriminatedUnion('result_type', [
    TicketSearchResult,
    UserSearchResult,
    OrganizationSearchResult,
  ]),
  'One search hit: a ticket, a user or an organisation.',
);

/** A page of mixed results. */
export const SearchResponse = named(
  'SearchResponse',
  listResponse('results', SearchResult),
  'A page of search results.',
);

export const search = defineOperation({
  operationId: 'search',
  method: 'GET',
  path: '/search',
  tag: 'Search',
  summary: 'Search tickets, customers and organisations',
  description:
    'Without result_type the results come grouped: tickets, then users, then organisations, ' +
    'each group best match first (scores of different kinds cannot be compared, #110 question ' +
    '2). With result_type, one kind only. ' +
    'Free text plus operators such as `status:open assignee:me`; an unknown operator is searched ' +
    'as plain words. Ticket results follow the ticket scope of the caller (IAM-06); user and ' +
    'organisation results are left out unless the caller may read them (TKT-08).',
  access: { kind: 'session', capability: 'ticket.read' },
  query: listQuery(null, {
    query: z.string().min(1).max(500).describe('Search words and operators'),
    result_type: z
      .enum(['ticket', 'user', 'organization'])
      .optional()
      .describe('Return only this kind of result'),
  }),
  responses: { 200: { description: 'A page of results', schema: SearchResponse } },
});

/** Every Search operation. */
export const searchOperations = [search] as const;
