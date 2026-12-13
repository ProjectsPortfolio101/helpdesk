// helpdesk/no-sql-raw: refuses Drizzle's `sql.raw(...)` (INFRA-03, moved from TEN-02). sql.raw pastes
// text into a statement unescaped, so input would become SQL. packages/db/src/tenant.ts is the one
// file allowed to use it, configured in eslint.js.

/**
 * True when `node` is `sql` or something ending in `.sql` (for example `drizzle.sql`).
 *
 * @param {import('estree').Node} node
 */
function isSql(node) {
  if (node.type === 'Identifier') return node.name === 'sql';
  return (
    node.type === 'MemberExpression' &&
    !node.computed &&
    node.property.type === 'Identifier' &&
    node.property.name === 'sql'
  );
}

/** @type {import('eslint').Rule.RuleModule} */
export default {
  meta: {
    type: 'problem',
    docs: { description: 'sql.raw is allowed only in packages/db/src/tenant.ts.' },
    schema: [],
    messages: {
      sqlRaw:
        'sql.raw pastes text into SQL unescaped. Use bound parameters or sql.identifier; only packages/db/src/tenant.ts may use sql.raw.',
    },
  },
  create(context) {
    return {
      MemberExpression(node) {
        if (!isSql(node.object)) return;
        const { property } = node;
        const named = !node.computed && property.type === 'Identifier' && property.name === 'raw';
        const indexed = node.computed && property.type === 'Literal' && property.value === 'raw';
        if (named || indexed) context.report({ node, messageId: 'sqlRaw' });
      },
      // `const { raw } = sql` would bypass the member check.
      VariableDeclarator(node) {
        if (node.init === null || node.init === undefined || !isSql(node.init)) return;
        if (node.id.type !== 'ObjectPattern') return;
        const takesRaw = node.id.properties.some(
          (p) => p.type === 'Property' && p.key.type === 'Identifier' && p.key.name === 'raw',
        );
        if (takesRaw) context.report({ node, messageId: 'sqlRaw' });
      },
    };
  },
};
