// Renders the two generated files in memory: openapi.json and the typed client.
// ARCH-02a, ADR 0008 sections 1 and 15 (the drift check). This module WRITES NOTHING: the CLI
// (`generate.cli.ts`) is the only writer, and the drift test compares what this returns with the
// committed bytes. Keeping the render and the write apart is what lets the drift check fail: a test
// that had to write the committed files to see fresh output then compared a file with itself.
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';
import { lintSpec } from '../rules/lint-spec.ts';
import { buildClientSource } from './build-client.ts';
import { buildOpenApiDocument } from './build-openapi-document.ts';

const packageRoot = new URL('../../', import.meta.url);

/** Where the generated document is committed: `packages/api-spec/openapi.json`. */
export const committedDocumentPath = fileURLToPath(new URL('openapi.json', packageRoot));
/** Where the generated client is committed: `packages/api-spec/src/client/api-client.ts`. */
export const committedClientPath = fileURLToPath(new URL('src/client/api-client.ts', packageRoot));

/** The final text of both generated files, exactly as they are committed. */
export interface RenderedContract {
  /** The bytes of `packages/api-spec/openapi.json`. */
  openapiJson: string;
  /** The bytes of `packages/api-spec/src/client/api-client.ts`. */
  clientSource: string;
}

/** Thrown by `renderContract` when the spec lint finds a problem; nothing is rendered. */
export class SpecLintError extends Error {
  /** One message per problem, each naming its operation (`<METHOD> <path>` and operationId). */
  readonly problems: readonly string[];

  constructor(problems: readonly string[]) {
    super(`spec lint: ${problems.length} problem(s):\n${problems.join('\n')}`);
    this.name = 'SpecLintError';
    this.problems = problems;
  }
}

/**
 * Formats `text` with the repo's Prettier config as it applies to `committedPath`. The config and
 * the parser are always resolved from the committed path, never from where the text will be
 * written, so `--out <dir>` and the drift test get the same bytes as the committed file.
 */
async function formatted(text: string, committedPath: string): Promise<string> {
  const config = (await resolveConfig(committedPath)) ?? {};
  return format(text, { ...config, filepath: committedPath });
}

/**
 * Builds the OpenAPI document and the client from the Zod contract, lints the document, and
 * returns both as Prettier-formatted text. Reads only the Prettier config; writes no file.
 * Throws `SpecLintError` when `lintSpec` reports a problem.
 */
export async function renderContract(): Promise<RenderedContract> {
  const document = buildOpenApiDocument();
  const problems = lintSpec(document);
  if (problems.length > 0) throw new SpecLintError(problems.map((problem) => problem.message));
  return {
    openapiJson: await formatted(JSON.stringify(document), committedDocumentPath),
    clientSource: await formatted(buildClientSource(document), committedClientPath),
  };
}
