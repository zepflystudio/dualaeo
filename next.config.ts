import createMDX from '@next/mdx';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  pageExtensions: ['ts', 'tsx', 'mdx'],
  serverExternalPackages: ['pg-boss'],
  // `pnpm lint` is its own gate step, so the build does not re-run ESLint.
  eslint: { ignoreDuringBuilds: true },
};

const withMDX = createMDX({});

export default withMDX(nextConfig);
