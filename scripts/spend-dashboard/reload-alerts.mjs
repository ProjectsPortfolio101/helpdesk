// Tells a running Grafana to re-read the budget-warning alert rules when their file changes (INFRA-07).
// Grafana loads file-provisioned alert rules at start-up only; without this a new budget or phase would
// need a restart. Runs as the `alert-reload` compose service, apart from the generator on purpose: the
// generator writes files and has no network, this one has the network and the admin login and writes nothing.
// Usage: node reload-alerts.mjs            watch the file and reload Grafana after each change (never returns)
//        node reload-alerts.mjs --check    exit 0 only when Grafana has loaded the file as it is now (health check)
// Environment: GRAFANA_URL (http://otel-lgtm:3000), GRAFANA_ADMIN_PASSWORD (from .env via compose; never
// in the repo), GRAFANA_ADMIN_USER (default admin), ALERT_RULES_FILE, RELOAD_STATE_FILE.
import { createHash } from 'node:crypto';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';

const RULES_FILE = process.env.ALERT_RULES_FILE ?? '/rules/build-spend-alerts.json';
// A directory only this service owns (a private tmpfs in compose), not the shared /tmp: a temp name there can be
// predicted and pre-created by another process (CodeQL js/insecure-temporary-file); here nobody else can write.
const STATE_FILE = process.env.RELOAD_STATE_FILE ?? '/state/alert-reload.state';

/** SHA-256 of the rules file as it is now, or null when the generator has not written it yet. */
function rulesHash() {
  try {
    return createHash('sha256').update(readFileSync(RULES_FILE)).digest('hex');
  } catch {
    return null;
  }
}

/**
 * POSTs to Grafana's admin provisioning API, which makes it re-read every file-provisioned alert rule
 * (POST /api/admin/provisioning/alerting/reload, admin login required). Throws with Grafana's status when
 * it refuses and with the network error when it is unreachable, so the caller retries on the next tick.
 */
async function reloadGrafana() {
  const { GRAFANA_URL, GRAFANA_ADMIN_PASSWORD } = process.env;
  if (!GRAFANA_URL || !GRAFANA_ADMIN_PASSWORD) {
    throw new Error('GRAFANA_URL and GRAFANA_ADMIN_PASSWORD must both be set');
  }
  const login = Buffer.from(
    `${process.env.GRAFANA_ADMIN_USER ?? 'admin'}:${GRAFANA_ADMIN_PASSWORD}`,
  );
  const res = await fetch(new URL('/api/admin/provisioning/alerting/reload', GRAFANA_URL), {
    method: 'POST',
    headers: { Authorization: `Basic ${login.toString('base64')}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Grafana answered ${res.status} to the alert reload`);
}

/** Records which rules file Grafana has loaded, written via rename so a health check never reads half of it. */
function recordLoaded(hash) {
  const temp = `${STATE_FILE}.tmp`;
  writeFileSync(temp, hash);
  renameSync(temp, STATE_FILE);
}

if (process.argv.includes('--check')) {
  const hash = rulesHash();
  let loaded = null;
  try {
    loaded = readFileSync(STATE_FILE, 'utf8');
  } catch {
    /* nothing loaded yet */
  }
  if (hash === null || loaded !== hash) {
    console.error('Grafana has not loaded the current alert rules yet');
    process.exit(1);
  }
  console.log('Grafana has loaded the current alert rules');
} else {
  let lastError = '';
  const tick = async () => {
    const hash = rulesHash();
    let loaded = null;
    try {
      loaded = readFileSync(STATE_FILE, 'utf8');
    } catch {
      /* first run */
    }
    if (hash === null || hash === loaded) return;
    try {
      await reloadGrafana();
      recordLoaded(hash);
      lastError = '';
      console.log(`Grafana reloaded the alert rules (${hash.slice(0, 12)})`);
    } catch (error) {
      // Once per distinct message, not every 15 seconds while Grafana is still starting.
      if (error.message !== lastError) console.error(`alert reload pending: ${error.message}`);
      lastError = error.message;
    }
  };
  await tick();
  setInterval(tick, 15_000);
}
