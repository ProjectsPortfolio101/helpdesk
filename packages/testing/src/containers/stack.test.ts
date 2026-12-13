// Unit tests for the pinned images of the Testcontainers stack (containers/stack.ts), without Docker.
// Story: INFRA-03 ("the containers helper (Postgres 18 and Valkey 9 through Testcontainers)").
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { POSTGRES_IMAGE, VALKEY_IMAGE } from './stack';

const COMPOSE = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', 'docker-compose.yml'),
  'utf8',
);

/** The `image:` value of a docker-compose service, so the test follows the compose file. */
function composeImage(service: string): string {
  const block = new RegExp(`^  ${service}:\\n(?:    .*\\n|\\n)*?    image: (\\S+)`, 'm').exec(
    COMPOSE,
  );
  if (!block?.[1]) throw new Error(`docker-compose.yml has no image for service ${service}`);
  return block[1];
}

describe('@INFRA-03 containers/stack.ts: the images tests run on', () => {
  it('@unit Postgres is major version 18, pinned by digest', () => {
    expect(POSTGRES_IMAGE).toMatch(/^postgres:18[\w.-]*@sha256:[0-9a-f]{64}$/);
  });

  it('@unit Valkey is major version 9, pinned by digest', () => {
    expect(VALKEY_IMAGE).toMatch(/^valkey\/valkey:9[\w.-]*@sha256:[0-9a-f]{64}$/);
  });

  it('@unit both images are the ones docker-compose.yml runs, so tests and the product share a database', () => {
    expect(POSTGRES_IMAGE).toBe(composeImage('postgres'));
    expect(VALKEY_IMAGE).toBe(composeImage('valkey'));
  });
});
