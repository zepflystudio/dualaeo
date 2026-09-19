import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ['pg-boss'],
  eslint: { ignoreDuringBuilds: true },
  typedRoutes: false,
};

export default nextConfig;
