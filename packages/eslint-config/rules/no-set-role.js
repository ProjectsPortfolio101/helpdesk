// helpdesk/no-set-role: refuses SET ROLE, SET LOCAL ROLE and SET SESSION ROLE in application code
// (INFRA-03, moved from TEN-02; ADR 0002). The API connects as the app role and stays there; a role
// switch is how a bug would step around row-level security. Exemptions (leak tests, the privileged
// seed tool) are configured per file in eslint.js, each with its reason.

import { PLACEHOLDER, textOfStringNode } from './string-text.js';

const SET_ROLE = /\bset\s+(?:(?:local|session)\s+)?role\b/i;

/** @type {import('eslint').Rule.RuleModule} */
export default {
  meta: {
    type: 'problem',
    docs: { description: 'Application code never switches database role (ADR 0002).' },
    schema: [],
    messages: {
      setRole:
        'Never SET ROLE: connect as the app role and stay there, so row-level security cannot be stepped around (ADR 0002).',
    },
  },
  create(context) {
    /** @param {import('estree').Node} node */
    function check(node) {
      // An interpolation becomes a space, so `SET LOCAL ROLE ${role}` is still seen.
      const text = textOfStringNode(node)?.replaceAll(PLACEHOLDER, ' ');
      if (text !== undefined && SET_ROLE.test(text)) context.report({ node, messageId: 'setRole' });
    }
    return { Literal: check, TemplateLiteral: check };
  },
};
