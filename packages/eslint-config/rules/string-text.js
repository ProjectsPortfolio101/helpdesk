// Shared helper of the helpdesk lint rules (INFRA-03): the SQL text a string or template carries.
// The rules scan text, not syntax, because the same SQL reaches the database as a plain string, a
// tagged template or a template with interpolations, and all three must be caught.

/** Stands for one `${...}` interpolation in text returned by `textOfStringNode`. */
export const PLACEHOLDER = '\u0000';

/**
 * Returns the text of a string literal or a template literal, or `null` for any other node.
 *
 * @param {import('estree').Node} node an ESTree node.
 * @returns {string | null} the cooked text; each interpolation of a template becomes PLACEHOLDER, so a
 *   rule can tell "a value is here" from "the literal `true` is here" without evaluating anything.
 */
export function textOfStringNode(node) {
  if (node.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node.type === 'TemplateLiteral') {
    return node.quasis.map((quasi) => quasi.value.cooked ?? quasi.value.raw).join(PLACEHOLDER);
  }
  return null;
}
