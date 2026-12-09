// OSV advisory check for `pnpm osv` (INFRA-01, SEC-05). Reads every package@version pinned in
// pnpm-lock.yaml, asks the OSV database (https://api.osv.dev) about each one, and fails when any
// has a HIGH or CRITICAL advisory, naming the package and advisory IDs. Complements `pnpm audit`
// (which uses the npm registry data) with the OSV feed; no extra software is needed.
// Fails closed: if OSV cannot be reached the step fails rather than silently passing.
// MAL-* records (known malicious packages) are always treated as critical. Records without a
// severity label are printed as warnings and do not fail the step.
import { readFileSync } from 'node:fs';

const OSV = 'https://api.osv.dev/v1';
const FAIL_ON = new Set(['HIGH', 'CRITICAL']);
const lockfile = new URL('../pnpm-lock.yaml', import.meta.url);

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

/** POST/GET JSON with a few retries so a network blip does not fail the build. */
async function osv(path, body) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`${OSV}${path}`, {
        method: body ? 'POST' : 'GET',
        headers: body ? { 'content-type': 'application/json' } : {},
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      if (attempt === 3)
        throw new Error(`OSV request ${path} failed: ${err.message}`, { cause: err });
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

/** Returns the severity label of an OSV record: HIGH, CRITICAL, MODERATE, LOW or UNKNOWN. */
function severityOf(vuln) {
  if (vuln.id.startsWith('MAL-')) return 'CRITICAL';
  return (vuln.database_specific?.severity ?? 'UNKNOWN').toUpperCase();
}

async function main() {
  const pkgs = lockedPackages(readFileSync(lockfile, 'utf8'));
  const hits = new Map(); // advisory id -> packages it affects
  for (let i = 0; i < pkgs.length; i += 500) {
    const chunk = pkgs.slice(i, i + 500);
    const { results } = await osv('/querybatch', {
      queries: chunk.map((p) => ({
        package: { name: p.name, ecosystem: 'npm' },
        version: p.version,
      })),
    });
    results.forEach((r, j) => {
      for (const v of r.vulns ?? []) {
        const list = hits.get(v.id) ?? [];
        list.push(`${chunk[j].name}@${chunk[j].version}`);
        hits.set(v.id, list);
      }
    });
  }

  let failures = 0;
  for (const [id, affected] of hits) {
    const vuln = await osv(`/vulns/${encodeURIComponent(id)}`);
    const severity = severityOf(vuln);
    if (FAIL_ON.has(severity)) {
      failures++;
      console.error(`osv: ${severity} ${id} in ${affected.join(', ')}: ${vuln.summary ?? ''}`);
    } else if (severity === 'UNKNOWN') {
      console.warn(`osv: warning, no severity for ${id} in ${affected.join(', ')}`);
    }
  }
  console.log(
    `osv: checked ${pkgs.length} locked packages, ${failures} high or critical advisories`,
  );
  process.exit(failures ? 1 : 0);
}

await main().catch((err) => {
  console.error(`osv: ${err.message}`);
  process.exit(1);
});
