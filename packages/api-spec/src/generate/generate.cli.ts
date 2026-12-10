// `pnpm --filter @helpdesk/api-spec generate`: writes openapi.json and the typed client, rendered
// from the Zod contract by `renderContract()` (lint-checked and Prettier-formatted, so running it
// twice leaves the tree unchanged). ARCH-02a, ADR 0008 sections 1 and 15.
//
//   node src/generate/generate.cli.ts              writes the two committed files:
//                                                  openapi.json and src/client/api-client.ts
//   node src/generate/generate.cli.ts --out <dir>  writes ONLY <dir>/openapi.json and
//                                                  <dir>/api-client.ts (the same bytes); the
//                                                  committed files are not touched. Tests use this.
//
// Exit code 0 when both files were written. Exit code 1, with NOTHING written, when the spec lint
// finds a problem or the arguments are wrong. There is no check mode: the drift check is the unit
// test in openapi-document.test.ts, which compares `renderContract()` with the committed bytes.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import {
  committedClientPath,
  committedDocumentPath,
  type RenderedContract,
  renderContract,
  SpecLintError,
} from './render-contract.ts';

/** Where the two files go: the committed paths, or `<dir>/openapi.json` and `<dir>/api-client.ts`. */
interface Targets {
  documentPath: string;
  clientPath: string;
  /** What the success line says was written. */
  label: string;
}

/** Reads the arguments. Returns an error message for anything but no arguments or `--out <dir>`. */
function targetsFrom(args: readonly string[]): Targets | string {
  if (args.length === 0) {
    return {
      documentPath: committedDocumentPath,
      clientPath: committedClientPath,
      label: 'packages/api-spec/openapi.json and packages/api-spec/src/client/api-client.ts',
    };
  }
  const [flag, dir, ...rest] = args;
  if (flag !== '--out' || dir === undefined || dir === '' || rest.length > 0) {
    return 'usage: generate.cli.ts [--out <dir>]';
  }
  const out = resolve(dir);
  return {
    documentPath: join(out, 'openapi.json'),
    clientPath: join(out, 'api-client.ts'),
    label: `${join(out, 'openapi.json')} and ${join(out, 'api-client.ts')}`,
  };
}

async function main(): Promise<number> {
  const targets = targetsFrom(process.argv.slice(2));
  if (typeof targets === 'string') {
    console.error(targets);
    return 1;
  }

  // Render both files before writing either: a lint problem or a formatting error leaves the
  // target directory exactly as it was.
  let rendered: RenderedContract;
  try {
    rendered = await renderContract();
  } catch (error) {
    if (!(error instanceof SpecLintError)) throw error;
    for (const problem of error.problems) console.error(`spec lint: ${problem}`);
    console.error(`spec lint: ${error.problems.length} problem(s); nothing written.`);
    return 1;
  }

  await mkdir(dirname(targets.documentPath), { recursive: true });
  await writeFile(targets.documentPath, rendered.openapiJson);
  await mkdir(dirname(targets.clientPath), { recursive: true });
  await writeFile(targets.clientPath, rendered.clientSource);
  console.log(`Wrote ${targets.label}`);
  return 0;
}

process.exitCode = await main();
