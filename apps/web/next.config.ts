import type { NextConfig } from 'next';
import * as path from 'node:path';

const nextConfig: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: path.join(__dirname, '../../'),
  experimental: {
    middlewareClientMaxBodySize: '2gb',
  },
  transpilePackages: ['@televault/shared'],
  images: {
    unoptimized: true,
  },
  async rewrites() {
    const backendUrl = process.env.INTERNAL_API_URL || 'http://localhost:4000';
    return [
      {
        source: '/api/v1/:path*',
        destination: `${backendUrl}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
