// Vitest config for the throwaway auth spike (ARCH-02c). Integration tests talk to a real Postgres
// container and hash passwords with argon2id, so the default 5 s per test is too tight.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['*.integration.test.ts'],
    testTimeout: 60_000,
    fileParallelism: false,
  },
});
