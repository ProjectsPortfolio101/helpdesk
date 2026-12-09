// Database roles the apps run as (ARCH-01a, ADR 0002). Created by migrations/0001_roles-and-extensions.sql.
// Neither is a superuser, has BYPASSRLS, owns a table or is a member of a role that does.

/** Role names: `api` for apps/api, `worker` for apps/worker. The migrator role is deliberately not listed. */
export const ROLES: { readonly api: string; readonly worker: string } = {
  api: 'helpdesk_api',
  worker: 'helpdesk_worker',
};
