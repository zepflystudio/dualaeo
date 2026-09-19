import createMDX from '@next/mdx';
import type { NextConfig } from 'next';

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
  serverExternalPackages: ['pg-boss'],
  // `pnpm lint` is its own gate step, so the build does not re-run ESLint.
  eslint: { ignoreDuringBuilds: true },
  poweredByHeader: false,
  // Standalone output is for the Docker image; `next start` cannot serve it.
  output: process.env.NEXT_OUTPUT === 'standalone' ? 'standalone' : undefined,
  async headers() {
    return [{ source: '/:path*', headers: SECURITY_HEADERS }];
  },
};

const withMDX = createMDX({});

export default withMDX(nextConfig);
