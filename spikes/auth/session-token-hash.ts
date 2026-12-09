/**
 * Stores session tokens hashed (SEC-03) under Better Auth 1.7, which stores them in plain text and
 * has no option to change that (ARCH-02c spike, throwaway).
 *
 * It wraps the database adapter: on the way in, `session.token` is replaced by its SHA-256 hash in
 * inserted data and in `where token = ...` lookups; on the way out, the row's token is swapped back
 * to the raw value the caller supplied, so Better Auth keeps working with the raw token (it sets the
 * cookie from the created row). The database only ever sees the hash.
 *
 * Limit, recorded in ADR 0005: a session row read by something other than its token (for example
 * "list my sessions") comes back with the hash, and feeding that hash back in as a token will not
 * match. Flows that do that (list/revoke-other sessions) must work by session id instead.
 */
import { createHash } from 'node:crypto';
import type { BetterAuthOptions } from 'better-auth';
import type { DBAdapter, Where } from 'better-auth/adapters';

type Adapter = DBAdapter<BetterAuthOptions>;
type AdapterFactory = (options: BetterAuthOptions) => Adapter;
type Row = Record<string, unknown>;

export const hashSessionToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');

/** Remembers hash -> raw for one adapter call, so that call's results can carry the raw token. */
class Seen {
  readonly #raw = new Map<string, string>();
  hash(token: string): string {
    const hashed = hashSessionToken(token);
    this.#raw.set(hashed, token);
    return hashed;
  }
  where(where: Where[] | undefined): Where[] | undefined {
    return where?.map((clause) => {
      if (clause.field !== 'token') return clause;
      if (typeof clause.value === 'string') return { ...clause, value: this.hash(clause.value) };
      if (Array.isArray(clause.value)) {
        return { ...clause, value: clause.value.map((v) => this.hash(String(v))) };
      }
      return clause;
    });
  }
  restore<T>(row: T): T {
    if (row === null || typeof row !== 'object') return row;
    const token = (row as Row)['token'];
    const raw = typeof token === 'string' ? this.#raw.get(token) : undefined;
    return raw === undefined ? row : ({ ...row, token: raw } as T);
  }
}

function wrap<A extends Omit<Adapter, 'transaction'>>(inner: A): A {
  const isSession = (model: string): boolean => model === 'session';
  return {
    ...inner,
    create: async (args: Parameters<Adapter['create']>[0]) => {
      const token: unknown = args.data['token'];
      if (!isSession(args.model) || typeof token !== 'string') return inner.create(args);
      const seen = new Seen();
      const created = await inner.create({
        ...args,
        data: { ...args.data, token: seen.hash(token) },
      });
      return seen.restore(created);
    },
    findOne: async (args: Parameters<Adapter['findOne']>[0]) => {
      if (!isSession(args.model)) return inner.findOne(args);
      const seen = new Seen();
      const where = seen.where(args.where) ?? args.where;
      return seen.restore(await inner.findOne({ ...args, where }));
    },
    findMany: async (args: Parameters<Adapter['findMany']>[0]) => {
      if (!isSession(args.model)) return inner.findMany(args);
      const seen = new Seen();
      const rows = await inner.findMany({ ...args, where: seen.where(args.where) });
      return rows.map((row) => seen.restore(row));
    },
    update: async (args: Parameters<Adapter['update']>[0]) => {
      if (!isSession(args.model)) return inner.update(args);
      const seen = new Seen();
      const where = seen.where(args.where) ?? args.where;
      return seen.restore(await inner.update({ ...args, where }));
    },
    updateMany: async (args: Parameters<Adapter['updateMany']>[0]) => {
      if (!isSession(args.model)) return inner.updateMany(args);
      return inner.updateMany({ ...args, where: new Seen().where(args.where) ?? args.where });
    },
    delete: async (args: Parameters<Adapter['delete']>[0]) => {
      if (!isSession(args.model)) return inner.delete(args);
      return inner.delete({ ...args, where: new Seen().where(args.where) ?? args.where });
    },
    deleteMany: async (args: Parameters<Adapter['deleteMany']>[0]) => {
      if (!isSession(args.model)) return inner.deleteMany(args);
      return inner.deleteMany({ ...args, where: new Seen().where(args.where) ?? args.where });
    },
    count: async (args: Parameters<Adapter['count']>[0]) => {
      if (!isSession(args.model)) return inner.count(args);
      return inner.count({ ...args, where: new Seen().where(args.where) });
    },
  } as A;
}

/** Wraps an adapter factory (for example `drizzleAdapter(db, config)`) so session tokens are stored hashed. */
export function withHashedSessionTokens(factory: AdapterFactory): AdapterFactory {
  return (options) => {
    const inner = factory(options);
    return {
      ...wrap(inner),
      transaction: (callback) => inner.transaction((trx) => callback(wrap(trx))),
    };
  };
}
