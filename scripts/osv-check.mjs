// OSV advisory check for `pnpm osv` (INFRA-01, SEC-05). Reads every package@version pinned in
// pnpm-lock.yaml, asks the OSV database (https://api.osv.dev) about each one, and fails when any
// has a HIGH or CRITICAL advisory, naming the package and advisory IDs. Complements `pnpm audit`
// (which uses the npm registry data) with the OSV feed; no extra software is needed.
// Fails closed: if OSV cannot be reached the step fails rather than silently passing.
// MAL-* records (known malicious packages) are always treated as critical. Severity comes from the
// record's label and from its CVSS v3 vector or numeric score (7.0 or more counts as high). A record
// with no usable severity fails the step too, unless its ID is listed with a reason in
// scripts/osv-allowlist.txt.
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const OSV = 'https://api.osv.dev/v1';
const HIGH_SCORE = 7.0;
const CRITICAL_SCORE = 9.0;
const lockfile = new URL('../pnpm-lock.yaml', import.meta.url);
const allowlistFile = new URL('./osv-allowlist.txt', import.meta.url);

/**
 * Extracts unique {name, version} pairs from the `packages:` section of a pnpm v9 lockfile.
 * Keys look like `lodash@4.17.21:` or `'@scope/pkg@1.2.3':`. Workspace packages are not listed there.
 * @param {string} text lockfile contents
 * @returns {{name: string, version: string}[]}
 */
function lockedPackages(text) {
  const out = [];
  let inPackages = false;
  for (const line of text.split('\n')) {
    if (/^\S/.test(line)) inPackages = line.startsWith('packages:');
    if (!inPackages) continue;
    const m = /^ {2}'?((?:@[^/@]+\/)?[^@'\s]+)@([^':\s]+)'?:\s*$/.exec(line);
    if (m) out.push({ name: m[1], version: m[2] });
  }
  return out;
}

/**
 * Loads advisory IDs accepted despite having no usable severity. File format: one
 * `<ID> <reason>` per line, `#` starts a comment.
 * @returns {Set<string>} the allowlisted IDs
 */
function loadAllowlist() {
  if (!existsSync(allowlistFile)) return new Set();
  return new Set(
    readFileSync(allowlistFile, 'utf8')
      .split('\n')
      .map((l) => l.replace(/#.*/, '').trim())
      .filter(Boolean)
      .map((l) => l.split(/\s+/)[0]),
  );
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * POST/GET JSON to OSV. Network errors, 5xx, 408 (timeout) and 429 (rate limit) responses are retried
 * up to 4 times with increasing backoff (1s, 2s, 4s, 8s). Other 4xx responses mean our request is
 * wrong, so they fail immediately.
 * @param {string} path API path under the OSV base URL
 * @param {object} [body] JSON body; when given the request is a POST
 * @returns {Promise<any>} parsed JSON response
 */
export async function osv(path, body) {
  const MAX_RETRIES = 4;
  for (let attempt = 0; ; attempt++) {
    let retryable = true;
    try {
      const res = await fetch(`${OSV}${path}`, {
        method: body ? 'POST' : 'GET',
        headers: body ? { 'content-type': 'application/json' } : {},
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(30_000),
      });
      if (res.ok) return await res.json();
      retryable = res.status >= 500 || res.status === 408 || res.status === 429;
      throw new Error(`HTTP ${res.status}`);
    } catch (err) {
      if (!retryable || attempt === MAX_RETRIES)
        throw new Error(`OSV request ${path} failed: ${err.message}`, { cause: err });
      await sleep(1000 * 2 ** attempt);
    }
  }
}

/**
 * Computes the CVSS v3.0/v3.1 base score from a vector such as
 * `CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H`.
 * @param {string} vector
 * @returns {number | null} score 0 to 10, or null when it is not a parsable v3 vector
 */
export function cvss3Score(vector) {
  if (!/^CVSS:3\.[01]\//.test(vector)) return null;
  const m = Object.fromEntries(
    vector
      .split('/')
      .slice(1)
      .map((kv) => kv.split(':')),
  );
  if (m.S !== 'U' && m.S !== 'C') return null;
  const changed = m.S === 'C';
  const AV = { N: 0.85, A: 0.62, L: 0.55, P: 0.2 }[m.AV];
  const AC = { L: 0.77, H: 0.44 }[m.AC];
  const UI = { N: 0.85, R: 0.62 }[m.UI];
  const PR = (changed ? { N: 0.85, L: 0.68, H: 0.5 } : { N: 0.85, L: 0.62, H: 0.27 })[m.PR];
  const cia = { H: 0.56, L: 0.22, N: 0 };
  const [C, I, A] = [cia[m.C], cia[m.I], cia[m.A]];
  if ([AV, AC, UI, PR, C, I, A].some((x) => x === undefined)) return null;
  const iss = 1 - (1 - C) * (1 - I) * (1 - A);
  const impact = changed ? 7.52 * (iss - 0.029) - 3.25 * (iss - 0.02) ** 15 : 6.42 * iss;
  if (impact <= 0) return 0;
  const raw = (changed ? 1.08 : 1) * (impact + 8.22 * AV * AC * PR * UI);
  // CVSS "round up" to one decimal (the epsilon guards against float noise such as 7.500000001).
  return Math.ceil(Math.min(raw, 10) * 10 - 1e-9) / 10;
}

/**
 * Derives the severity of an OSV record from every source it offers and returns the worst:
 * CRITICAL or HIGH (the step fails), LOWER (rated, below high) or UNKNOWN (nothing usable: the step
 * fails unless allowlisted). Sources: MAL- IDs, `database_specific.severity` labels (also under
 * `affected[]`), and `severity[]` entries whose score is a CVSS v3 vector or a plain number. A record
 * with only a CVSS v4 vector is not scored here and counts as UNKNOWN unless it has a label.
 * @param {object} vuln an OSV vulnerability record
 * @returns {'CRITICAL' | 'HIGH' | 'LOWER' | 'UNKNOWN'}
 */
export function severityOf(vuln) {
  if (vuln.id.startsWith('MAL-')) return 'CRITICAL';
  const labels = [
    vuln.database_specific?.severity,
    ...(vuln.affected ?? []).map((a) => a.database_specific?.severity),
  ]
    .filter((l) => typeof l === 'string')
    .map((l) => l.toUpperCase());
  const scores = (vuln.severity ?? [])
    .map((s) =>
      /^\d+(\.\d+)?$/.test(String(s.score)) ? Number(s.score) : cvss3Score(String(s.score)),
    )
    .filter((n) => n !== null);
  if (labels.includes('CRITICAL') || scores.some((n) => n >= CRITICAL_SCORE)) return 'CRITICAL';
  if (labels.includes('HIGH') || scores.some((n) => n >= HIGH_SCORE)) return 'HIGH';
  if (labels.length > 0 || scores.length > 0) return 'LOWER';
  return 'UNKNOWN';
}

/**
 * Asks OSV about every package, following `next_page_token` while a result is paginated.
 * @returns {Promise<Map<string, string[]>>} advisory id -> affected package@version list
 */
async function queryAll(pkgs) {
  const hits = new Map();
  for (let i = 0; i < pkgs.length; i += 500) {
    let pending = pkgs.slice(i, i + 500).map((pkg) => ({ pkg, token: undefined }));
    while (pending.length > 0) {
      const { results } = await osv('/querybatch', {
        queries: pending.map(({ pkg, token }) => ({
          package: { name: pkg.name, ecosystem: 'npm' },
          version: pkg.version,
          ...(token ? { page_token: token } : {}),
        })),
      });
      const next = [];
      results.forEach((r, j) => {
        const { pkg } = pending[j];
        for (const v of r.vulns ?? []) {
          const list = hits.get(v.id) ?? [];
          list.push(`${pkg.name}@${pkg.version}`);
          hits.set(v.id, list);
        }
        if (r.next_page_token) next.push({ pkg, token: r.next_page_token });
      });
      pending = next;
    }
  }
  return hits;
}

async function main() {
  const pkgs = lockedPackages(readFileSync(lockfile, 'utf8'));
  const allow = loadAllowlist();
  const hits = await queryAll(pkgs);

  let failures = 0;
  for (const [id, affected] of hits) {
    const vuln = await osv(`/vulns/${encodeURIComponent(id)}`);
    const severity = severityOf(vuln);
    const ids = [id, ...(vuln.aliases ?? [])];
    if (severity === 'UNKNOWN' && ids.some((i) => allow.has(i))) {
      console.warn(`osv: allowlisted (no severity) ${id} in ${affected.join(', ')}`);
    } else if (severity === 'UNKNOWN') {
      failures++;
      console.error(
        `osv: UNKNOWN severity ${id} in ${affected.join(', ')}: ${vuln.summary ?? ''} (review it, then list it in scripts/osv-allowlist.txt with a reason)`,
      );
    } else if (severity === 'HIGH' || severity === 'CRITICAL') {
      failures++;
      console.error(`osv: ${severity} ${id} in ${affected.join(', ')}: ${vuln.summary ?? ''}`);
    }
  }
  console.log(
    `osv: checked ${pkgs.length} locked packages, ${failures} high, critical or unrated advisories`,
  );
  process.exit(failures ? 1 : 0);
}

// Importable for the proofs in the PR; only runs the check when executed directly. Compare through
// pathToFileURL: a raw `file://${argv[1]}` string never matches when the path contains a space or
// another character that URLs encode, which would make this gate exit 0 having checked nothing.
// realpathSync: Node reports import.meta.url as the real path, so a symlinked argv[1] (a /tmp alias
// on macOS, a linked script) must be resolved too or the same silent exit 0 happens (INFRA-01 review).
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  await main().catch((err) => {
    console.error(`osv: ${err.message}`);
    process.exit(1);
  });
}
