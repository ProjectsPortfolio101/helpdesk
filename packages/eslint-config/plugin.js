// The `helpdesk` ESLint plugin: the three tenant-safety rules of INFRA-03 (ADR 0002). Registered as
// `helpdesk` in eslint.js, so the rule ids are helpdesk/no-session-set-config, helpdesk/no-set-role
// and helpdesk/no-sql-raw. Uses ESLint 10's own rule API; no new dependency.
import noSessionSetConfig from './rules/no-session-set-config.js';
import noSetRole from './rules/no-set-role.js';
import noSqlRaw from './rules/no-sql-raw.js';

/** The plugin object to register under the `helpdesk` namespace in a flat config. */
export default {
  meta: { name: 'helpdesk', version: '0.0.0' },
  rules: {
    'no-session-set-config': noSessionSetConfig,
    'no-set-role': noSetRole,
    'no-sql-raw': noSqlRaw,
  },
};
