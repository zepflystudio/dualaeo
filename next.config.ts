import createMDX from '@next/mdx';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

/** Headers that do not depend on a per-request nonce (CSP is set in middleware). */
const SECURITY_HEADERS = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), browsing-topics=()',
  },
  { key: 'X-DNS-Prefetch-Control', value: 'on' },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload',
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  pageExtensions: ['ts', 'tsx', 'mdx'],
  // Keep the Postgres driver out of the bundler: it loads `fs` and `pg-native`
  // conditionally, which webpack cannot statically resolve.
  serverExternalPackages: [
    'pg-boss',
    'pg',
    'pg-native',
    '@prisma/adapter-pg',
    // Sentry's OpenTelemetry hooks use dynamic require, which webpack cannot trace.
    '@sentry/nextjs',
    'require-in-the-middle',
    'import-in-the-middle',
  ],
  // `pnpm lint` is its own gate step, so the build does not re-run ESLint.
  eslint: { ignoreDuringBuilds: true },
  // NEXT_NO_BUILD_CACHE=1 skips webpack's on-disk cache (about 1 GB) for builders short on disk.
  ...(process.env.NEXT_NO_BUILD_CACHE === '1'
    ? {
        webpack: (config: { cache?: unknown }) => {
          config.cache = false;
          return config;
        },
      }
    : {}),
  // Standalone output traces every file the server could reach. On a builder
  // with 4 GB that step is what runs out of heap, and none of these can be
  // reached at runtime: they are build and test tooling, or source maps.
  outputFileTracingExcludes: {
    '*': [
      'node_modules/.pnpm/@esbuild+**',
      'node_modules/.pnpm/esbuild@**',
      'node_modules/.pnpm/@playwright+**',
      'node_modules/.pnpm/playwright*/**',
      'node_modules/.pnpm/typescript@**',
      'node_modules/.pnpm/eslint@**',
      'node_modules/.pnpm/@typescript-eslint+**',
      'node_modules/.pnpm/prettier@**',
      'node_modules/.pnpm/vitest@**',
      'node_modules/.pnpm/@vitest+**',
      '**/*.map',
      '**/*.d.ts',
    ],
  },
  poweredByHeader: false,
  // Standalone output is for the Docker image; `next start` cannot serve it.
  output: process.env.NEXT_OUTPUT === 'standalone' ? 'standalone' : undefined,
  async headers() {
    return [{ source: '/:path*', headers: SECURITY_HEADERS }];
  },
};

const withMDX = createMDX({});
const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

export default withNextIntl(withMDX(nextConfig));
