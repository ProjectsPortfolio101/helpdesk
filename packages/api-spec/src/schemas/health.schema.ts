// Liveness and readiness (OBS-03). ARCH-02a, ADR 0008. Mounted at the host root, outside
// /api/v1, and public: they return a status word and nothing else, so they leak no data.
import { z } from 'zod';
import { defineOperation } from './operation.ts';
import { named } from './registry.ts';

/** The whole body of a health answer. */
export const HealthResponse = named(
  'HealthResponse',
  z.object({ status: z.literal('ok') }),
  'The process is healthy.',
);

export const getHealth = defineOperation({
  operationId: 'getHealth',
  method: 'GET',
  path: '/healthz',
  base: 'root',
  tag: 'Health',
  summary: 'Liveness',
  description: 'The process is up. Checks no dependency.',
  access: { kind: 'public' },
  responses: { 200: { description: 'Alive', schema: HealthResponse } },
});

export const getReadiness = defineOperation({
  operationId: 'getReadiness',
  method: 'GET',
  path: '/readyz',
  base: 'root',
  tag: 'Health',
  summary: 'Readiness',
  description: 'Postgres, Valkey and storage are reachable; otherwise 503.',
  access: { kind: 'public' },
  responses: { 200: { description: 'Ready', schema: HealthResponse } },
  errors: [503],
});

/** Both health operations. */
export const healthOperations = [getHealth, getReadiness] as const;
