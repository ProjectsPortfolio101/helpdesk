// The registry of named schemas: every schema registered here becomes
// `#/components/schemas/<Name>` in openapi.json and a named type in the generated client.
// ARCH-02a, ADR 0008 section 2.
import { z } from 'zod';

/** Metadata the generator reads for a named schema. */
export interface ComponentMeta {
  /** PascalCase component name, unique across the contract. */
  id: string;
  /** One sentence for the OpenAPI document and the generated client's TSDoc. */
  description?: string;
}

/** The contract's own registry. Never use `z.globalRegistry`: other libraries write to it. */
export const contractRegistry = z.registry<ComponentMeta>();

const registeredIds = new Set<string>();

/**
 * Registers `schema` as a named component and returns the same schema, so declarations read
 * `export const Ticket = named('Ticket', z.object({...}))`.
 * Every request body and every response body must be named (the generator refuses inline ones).
 * Throws when the name is taken, so two resources cannot silently share one component name.
 */
export function named<T extends z.ZodType>(id: string, schema: T, description?: string): T {
  if (!/^[A-Z][A-Za-z0-9]*$/.test(id)) {
    throw new Error(`Component name "${id}" must be PascalCase (ADR 0008).`);
  }
  if (contractRegistry.has(schema)) {
    throw new Error(
      `Schema "${id}" is already registered; name a new schema, not an existing one.`,
    );
  }
  if (registeredIds.has(id)) {
    throw new Error(`Component name "${id}" is used twice (ADR 0008).`);
  }
  registeredIds.add(id);
  contractRegistry.add(schema, description === undefined ? { id } : { id, description });
  return schema;
}
