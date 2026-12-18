# Database roles

The application connects to Postgres as one of two roles, never as the owner of the tables:

- `helpdesk_api` runs the API (`apps/api`).
- `helpdesk_worker` runs background jobs (`apps/worker`).

Both roles are created by migration `0001_roles-and-extensions.sql`. Why they are built this way is
in [ADR 0002](../adr/0002-tenancy-and-rls.md).

## The migration login

Migrations run as a separate login, `helpdesk_migrator` on the local stack. It owns the tables. This login
must not be a superuser or have `BYPASSRLS`, and it must not be able to switch into a role that is one of
these. The migration runner checks the login that signed in before it creates anything. It refuses to run
if that login is a superuser or has `BYPASSRLS`, or if it can switch into such a role. There is no setting,
option or environment variable that turns this check off.

On the local stack, run `pnpm db:setup` once after `pnpm stack:up`. The script creates `helpdesk_migrator`
with the password from `POSTGRES_MIGRATOR_PASSWORD`. It reads that one key from `.env` when the variable is
not set. Run it again to change the password, because each run sets the password again. Then migrate as
the new login:

Enter the password at the prompt, so that it stays out of the shell history. Then migrate with the variable,
replacing `<database>` with your database name:

```text
read -rs POSTGRES_MIGRATOR_PASSWORD && export POSTGRES_MIGRATOR_PASSWORD
MIGRATION_DATABASE_URL="postgres://helpdesk_migrator:${POSTGRES_MIGRATOR_PASSWORD}@127.0.0.1:5432/<database>" pnpm --filter @helpdesk/db db:migrate
```

The shell fills in the password when the command runs. A password with characters such as `@` or `/` must be
URL-encoded inside the URL.

`db:migrate` reads only `MIGRATION_DATABASE_URL`. It does not load `.env`, and it does not fall back to
`DATABASE_URL`.

## What the roles must look like

Neither role may be a superuser, have `BYPASSRLS`, own a table, or be a member of any other role.
Any of these lets the application skip the tenant row-level security policies. When the app starts,
`connectDatabase()` checks all four and refuses to connect if one is true.

## Never grant a role to the app roles

Do not run `GRANT <any role> TO helpdesk_api` or `GRANT <any role> TO helpdesk_worker`, and do not
add them to any group. The start-up check only runs when the app starts, so a grant made afterwards
stays in place until the next restart. Do not rely on the check to catch it.

## Migration fails on a managed Postgres

The migration login is never a superuser, so migration `0001` can remove only memberships that the migration login itself granted. If `helpdesk_api` or `helpdesk_worker` already has a membership that someone else granted (a superuser, or the provider's admin login), `pnpm db:migrate` stops, applies nothing, and shows PostgreSQL's own message:

```text
Migration 0001_roles-and-extensions failed and was rolled back: permission denied to revoke role "<granted_role>"
```

Any `permission denied to revoke ...` message from `0001` means the same thing, and so does `Role ... is still a member of another role; revoke it by hand (ADR 0002)`. To fix it:

1. List the memberships. Run this as a user who can read `pg_auth_members`:

   ```sql
   SELECT g.rolname  AS granted_role,
          gr.rolname AS grantor,
          r.rolname  AS member_role
     FROM pg_auth_members m
     JOIN pg_roles g  ON g.oid  = m.roleid
     JOIN pg_roles gr ON gr.oid = m.grantor
     JOIN pg_roles r  ON r.oid  = m.member
    WHERE r.rolname IN ('helpdesk_api', 'helpdesk_worker');
   ```

2. Revoke each row as its grantor. Connect as the `grantor` role from the list, then run:

   ```sql
   REVOKE <granted_role> FROM <member_role> CASCADE;
   ```

   Replace the three names with the values from the row. Repeat for each row.

   If the grantor cannot log in, a superuser or admin can run `REVOKE <granted_role> FROM <member_role> GRANTED BY <grantor> CASCADE;`.

3. Run the list again. It must return no rows.

4. Rerun the migration: `pnpm db:migrate`.

Do not work around this by making the app role a superuser or giving it `BYPASSRLS`.

Do not create `helpdesk_api` or `helpdesk_worker` by hand before the first migration; let `0001` create them, then set their passwords.

## Passwords

The roles are created without a password, so nobody can log in as them until an operator sets one.
Set the password from an environment variable at deployment time, for example
`ALTER ROLE helpdesk_api PASSWORD <value from the environment>`. Never write a password into the
repository, a migration, a seed or this file. INFRA-02b will automate this step.
