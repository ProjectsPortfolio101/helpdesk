# Template: React component (web)

**Copy to:** `apps/web/src/features/<feature>/components/<name>.tsx`
**Test:** `<name>.test.tsx` beside it (Vitest + Testing Library, behaviour only); screens get a Playwright + axe spec.
**Rules:** no business rules, no `fetch`, no hard-coded strings, no raw colour/spacing values. Data comes
from the feature's `api/` hooks; primitives come from `@helpdesk/ui`; text comes from `next-intl`.

```tsx
// Ticket status badge for the agent inbox row: shows status as text + token colour, never colour alone.
// Story: WS-01. Design: DESIGN.md "Status badge".
'use client';

import { useTranslations } from 'next-intl';
import { Badge } from '@helpdesk/ui/components/badge';
import type { TicketStatus } from '@helpdesk/domain/ticket/ticket.types';
import { statusVariant } from '../utils/status-variant';

/** Props for {@link TicketStatusBadge}. */
export interface TicketStatusBadgeProps {
  /** Current ticket status from the API (`status` field). */
  status: TicketStatus;
}

/**
 * Renders a ticket's status as a labelled badge.
 * The visible label is the accessible name, so screen readers and colour-blind users get the same
 * information (A11Y-02: status never by colour alone).
 */
export function TicketStatusBadge({ status }: TicketStatusBadgeProps) {
  const t = useTranslations('agent.tickets.status');
  return <Badge variant={statusVariant(status)}>{t(status)}</Badge>;
}
```

**Data hook beside it** (`apps/web/src/features/<feature>/api/use-<thing>.ts`):

```ts
// TanStack Query hook for one ticket, over the generated API client. Story: WS-02.
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '#src/lib/api-client';

/** Query key factory: every key starts with the feature name so invalidation is targeted. */
export const ticketKeys = {
  one: (id: string) => ['tickets', id] as const,
};

/** Loads one ticket. Errors surface as RFC 9457 problems from the client (shape decided in ARCH-02a). */
export function useTicket(id: string) {
  return useQuery({
    queryKey: ticketKeys.one(id),
    queryFn: ({ signal }) => apiClient.tickets.get({ id }, { signal }),
  });
}
```

Widget components follow the same shape in Preact (`import { h } from 'preact'` is not needed with
the automatic JSX runtime), import nothing from `@helpdesk/ui`, and take strings from the widget formatter.
