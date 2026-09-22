import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // The email templates are .tsx, and they are imported by server code.
  plugins: [react()],
  resolve: { tsconfigPaths: true },
  test: {
    // DB-backed suites share one Postgres; give them room on slow machines.
    testTimeout: 30_000,
    hookTimeout: 60_000,
    fsModuleCache: true,
    // Several suites write to the same Postgres. Running files in parallel
    // makes aggregate assertions race against one another's inserts.
    fileParallelism: false,
    environment: 'node',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
    exclude: ['tests/e2e/**', 'node_modules/**'],
  },
});
