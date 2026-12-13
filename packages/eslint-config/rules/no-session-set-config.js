// helpdesk/no-session-set-config: refuses `set_config(...)` unless its third argument is the literal
// `true`, and refuses the statement forms `SET app.tenant_id ...` and `SET SESSION app.tenant_id ...`
// (INFRA-03, moved from TEN-02; ADR 0002). Each lives for the whole connection, so on a pooled
// connection one tenant's `app.tenant_id` leaks into the next request. `SET LOCAL app.tenant_id` is
// transaction-scoped and stays allowed.
import { PLACEHOLDER, textOfStringNode } from './string-text.js';

const CALL = /set_config\s*\(/gi;

/**
 * `SET app.tenant_id = x`, `SET app.tenant_id TO x`, and the same with `SESSION`. `SET LOCAL ...` cannot
 * match: after `SET` only an optional `SESSION` may precede the setting name. A bare `SET` is session
 * level by default in Postgres, which is why it is refused.
 */
const SESSION_SET = /\bset\s+(?:session\s+)?app\.tenant_id\s*(?:=|\bto\b)/i;

/**
 * Splits the argument list that starts at `start` (just after the opening parenthesis) at top-level
 * commas. Single-quoted SQL strings and nested parentheses are respected, so a comma inside
 * `'a,b'` or `coalesce(x, y)` does not split.
 *
 * @param {string} text the SQL text.
 * @param {number} start index just after `(`.
 * @returns {{ args: string[], closed: boolean }} the argument texts, untrimmed, and whether the closing
 *   parenthesis was found in this text (a call split across string pieces is not closed here).
 */
function splitArguments(text, start) {
  const args = [];
  let depth = 0;
  let quoted = false;
  let current = '';
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === "'") quoted = false;
      current += ch;
    } else if (ch === "'") {
      quoted = true;
      current += ch;
    } else if (ch === '(') {
      depth += 1;
      current += ch;
    } else if (ch === ')') {
      if (depth === 0) {
        args.push(current);
        return { args, closed: true };
      }
      depth -= 1;
      current += ch;
    } else if (ch === ',' && depth === 0) {
      args.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  args.push(current);
  return { args, closed: false };
}

/** @type {import('eslint').Rule.RuleModule} */
export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Only the transaction-local forms of set_config and SET app.tenant_id are allowed (ADR 0002).',
    },
    schema: [],
    messages: {
      sessionLevel:
        'app.tenant_id must be transaction-local: pass the literal true as the third argument of set_config, or use SET LOCAL, so it cannot outlive its transaction (ADR 0002).',
    },
  },
  create(context) {
    /** @param {import('estree').Node} node */
    function check(node) {
      const text = textOfStringNode(node);
      if (text === null) return;
      // An interpolation becomes a space, so `SET app.tenant_id = ${id}` is still seen.
      if (SESSION_SET.test(text.replaceAll(PLACEHOLDER, ' '))) {
        context.report({ node, messageId: 'sessionLevel' });
      }
      for (const match of text.matchAll(CALL)) {
        const { args, closed } = splitArguments(text, match.index + match[0].length);
        // A finished call with fewer than three arguments is prose such as "set_config(row_security)",
        // not a statement Postgres can run (it needs exactly three), so only unfinished or full calls count.
        if (closed && args.length < 3) continue;
        const third = args[2]?.replaceAll(PLACEHOLDER, '?').trim().toLowerCase();
        if (third !== 'true') context.report({ node, messageId: 'sessionLevel' });
      }
    }
    return { Literal: check, TemplateLiteral: check };
  },
};
