// Side-loaded records (`?include=users,groups,organizations`, PRD section 15). ARCH-02a, ADR 0008
// section 3. A side-load is a short summary, not the full record: it carries what a list or a
// ticket page needs to show a name, and never contact details, so including users on a ticket
// cannot hand an end user anyone's email address. The full record comes from its own resource.
import { z } from 'zod';
import { Uuid } from './conventions.ts';
import { named } from './registry.ts';

/** Roles as the API names them (ADR 0005: customers are `end_user`). */
export const UserRole = z.enum(['end_user', 'agent', 'admin', 'owner']);

/** A user referenced by the main records. An erased user keeps the ID with the name "Erased user". */
export const SideloadedUser = named(
  'SideloadedUser',
  z.object({
    id: Uuid,
    name: z.string(),
    role: UserRole,
    active: z.boolean().describe('False once deactivated: show "Assignee deactivated" (IAM-07)'),
  }),
  'A user referenced by the returned records, side-loaded once.',
);

/** A group referenced by the main records. */
export const SideloadedGroup = named(
  'SideloadedGroup',
  z.object({ id: Uuid, name: z.string() }),
  'A group referenced by the returned records, side-loaded once.',
);

/** An organisation referenced by the main records. */
export const SideloadedOrganization = named(
  'SideloadedOrganization',
  z.object({ id: Uuid, name: z.string() }),
  'An organisation referenced by the returned records, side-loaded once.',
);

/** The side-load names a resource may offer, mapped to their schemas. */
export const SIDELOADS = {
  users: SideloadedUser,
  groups: SideloadedGroup,
  organizations: SideloadedOrganization,
} as const;
