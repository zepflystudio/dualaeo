// Compiles the worker (src/worker.ts → dist/worker.mjs) and the seed
// (prisma/seed.ts → dist/seed.mjs) so production runs plain node: no tsx, no
// src/ in the image. Our code (and the generated Prisma client) is bundled;
// npm packages stay external and resolve from node_modules.
import { build } from 'esbuild';

/** `server-only` throws outside a React Server Component; the worker is server-side by definition. */
const serverOnlyShim = {
  name: 'server-only-shim',
  setup(b) {
    b.onResolve({ filter: /^server-only$/ }, () => ({ path: 'server-only', namespace: 'shim' }));
    b.onLoad({ filter: /.*/, namespace: 'shim' }, () => ({ contents: 'export {};', loader: 'js' }));
  },
};

/** `next` has no exports map, so Node's ESM resolver needs `next/headers.js`, not `next/headers`. */
const nextSubpaths = {
  name: 'next-subpaths',
  setup(b) {
    b.onResolve({ filter: /^next\/[\w-]+$/ }, (args) => ({ path: `${args.path}.js`, external: true }));
  },
};

await build({
  entryPoints: {
    worker: 'src/worker.ts',
    seed: 'prisma/seed.ts',
    'content-sync': 'scripts/content-sync.ts',
    'bootstrap-admin': 'src/bootstrap-admin.ts',
  },
  outdir: 'dist',
  outExtension: { '.js': '.mjs' },
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  packages: 'external',
  jsx: 'automatic',
  sourcemap: 'linked',
  logLevel: 'info',
  plugins: [serverOnlyShim, nextSubpaths],
  // Bundled CJS helpers may still call require(); give ESM output one.
  banner: {
    js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);",
  },
});
