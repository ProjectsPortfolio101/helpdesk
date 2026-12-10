/**
 * @ARCH-02a spec-lint scenarios (story #12): conventions are enforced by lint, and unauthenticated
 * access must be explicit (named public list).
 *
 * Interface assumptions (the architect keeps freedom over everything else):
 *  - `import { lintSpec } from '@helpdesk/api-spec/rules'`
 *      `(document: object, options?: { publicOperations?: PublicOperationEntry[] }) => Problem[]`
 *      Returns [] for a clean document. A Problem names its operation: serialised, it contains both
 *      `<METHOD> <path>` (for example "POST /tickets") and the `operationId`. `options.publicOperations`
 *      defaults to the named public list below.
 *  - `import { publicOperations } from '@helpdesk/api-spec/public-operations'`
 *      `Array<{ method: string; path: string; operationId: string; protection: string }>`: the named
 *      public list; `protection` says what guards the operation instead of a session (rate limit,
 *      provider signature, visitor token, invite token, or returns no data). Needs an
 *      `exports["./public-operations"]` entry in package.json.
 *  - the committed document is `packages/api-spec/openapi.json`; an operation "requires no session"
 *    when its effective `security` is an empty array (or absent with no document default).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { lintSpec } from '@helpdesk/api-spec/rules';
import { publicOperations } from '@helpdesk/api-spec/public-operations';
import { guardCommittedFiles } from '../__fixtures__/committed-files-guard.fixture.ts';
import {
  brokenCases,
  cleanDocument,
  documentWithEventStream,
  documentWithUnlistedPublicOperation,
  unlistedPublicOperation,
} from '../__fixtures__/spec-documents.fixture.ts';

guardCommittedFiles();

const committed = JSON.parse(
  readFileSync(new URL('../../openapi.json', import.meta.url), 'utf8'),
) as Record<string, unknown>;

/** True when a problem names the operation by `<METHOD> <path>` and by operationId. */
function names(problem: unknown, method: string, path: string, operationId: string): boolean {
  const text = JSON.stringify(problem);
  return text.includes(`${method} ${path}`) && text.includes(operationId);
}

describe('@ARCH-02a Conventions are enforced by lint', () => {
  it('@ARCH-02a @unit the conforming fixture document lints clean (baseline for the examples)', () => {
    expect(lintSpec(cleanDocument())).toEqual([]);
  });

  it('@ARCH-02a @unit the committed openapi.json lints clean', () => {
    expect(lintSpec(committed)).toEqual([]);
  });

  it.each(brokenCases)(
    '@ARCH-02a @unit fails an operation that $breaks, naming the operation',
    ({ document, method, path, operationId }) => {
      const problems = lintSpec(document);
      expect(problems.length).toBeGreaterThan(0);
      // Every problem is about the one broken operation, so the lint is not failing for another reason.
      for (const problem of problems) {
        expect(names(problem, method, path, operationId), JSON.stringify(problem)).toBe(true);
      }
    },
  );
});

describe('@ARCH-02a @security Unauthenticated access is explicit', () => {
  it('@ARCH-02a @unit @security fails an operation that needs no session and is not on the public list', () => {
    const problems = lintSpec(documentWithUnlistedPublicOperation());
    expect(problems.length).toBeGreaterThan(0);
    for (const problem of problems) {
      expect(
        names(
          problem,
          unlistedPublicOperation.method,
          unlistedPublicOperation.path,
          unlistedPublicOperation.operationId,
        ),
      ).toBe(true);
    }
  });

  it('@ARCH-02a @unit @security accepts the same operation once it is on the list with its protection', () => {
    const problems = lintSpec(documentWithUnlistedPublicOperation(), {
      publicOperations: [{ ...unlistedPublicOperation, protection: 'rate_limit' }],
    });
    expect(problems).toEqual([]);
  });

  it('@ARCH-02a @unit @security fails a listed public operation that declares no protection', () => {
    const problems = lintSpec(documentWithUnlistedPublicOperation(), {
      publicOperations: [{ ...unlistedPublicOperation } as never],
    });
    expect(problems.length).toBeGreaterThan(0);
    expect(
      problems.some((p) =>
        names(
          p,
          unlistedPublicOperation.method,
          unlistedPublicOperation.path,
          unlistedPublicOperation.operationId,
        ),
      ),
    ).toBe(true);
  });

  it('@ARCH-02a @unit @security every operation on the named public list declares its protection', () => {
    expect(publicOperations.length).toBeGreaterThan(0);
    for (const entry of publicOperations) {
      expect(typeof entry.protection, `${entry.method} ${entry.path}`).toBe('string');
      expect(entry.protection.trim().length, `${entry.method} ${entry.path}`).toBeGreaterThan(0);
    }
    const keys = publicOperations.map((e) => `${e.method.toUpperCase()} ${e.path}`);
    expect(new Set(keys).size).toBe(keys.length);
    // The two operations the story names as returning no data must be on the list.
    expect(publicOperations.map((e) => e.path)).toEqual(
      expect.arrayContaining(['/healthz', '/readyz']),
    );
  });

  it('@ARCH-02a @unit @security every public operation in the committed document is on the named list', () => {
    const listed = new Set(publicOperations.map((e) => `${e.method.toUpperCase()} ${e.path}`));
    const paths = committed['paths'] as Record<string, Record<string, { security?: unknown[] }>>;
    const unlisted: string[] = [];
    for (const [path, item] of Object.entries(paths)) {
      for (const [method, operation] of Object.entries(item)) {
        if (!['get', 'post', 'put', 'patch', 'delete'].includes(method)) continue;
        const security =
          operation.security ?? (committed['security'] as unknown[] | undefined) ?? [];
        if (security.length === 0 && !listed.has(`${method.toUpperCase()} ${path}`)) {
          unlisted.push(`${method.toUpperCase()} ${path}`);
        }
      }
    }
    expect(unlisted).toEqual([]);
  });
});

describe('@ARCH-02a a Server-Sent Events response names its events', () => {
  it('@ARCH-02a @unit a stream that names its event schema lints clean (baseline)', () => {
    expect(lintSpec(documentWithEventStream())).toEqual([]);
  });

  it('@ARCH-02a @unit fails a stream that names no events, naming the operation', () => {
    const problems = lintSpec(documentWithEventStream({ namesEvents: false }));
    expect(problems.length).toBeGreaterThan(0);
    for (const problem of problems) {
      expect(
        names(problem, 'GET', '/fixture_events', 'streamFixtureEvents'),
        JSON.stringify(problem),
      ).toBe(true);
    }
    expect(JSON.stringify(problems)).toContain('event-stream');
  });

  it('@ARCH-02a @unit fails a stream whose event schema does not exist', () => {
    const problems = lintSpec(
      documentWithEventStream({ eventRef: '#/components/schemas/NoSuchEvent' }),
    );
    expect(problems.length).toBeGreaterThan(0);
    expect(JSON.stringify(problems)).toContain('NoSuchEvent');
  });
});
