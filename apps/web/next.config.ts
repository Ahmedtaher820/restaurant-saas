import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./i18n/request.ts');

const apiInternalUrl = process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:3001';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@restaurant-saas/shared'],
  async rewrites() {
    return [
      {
        source: '/backend/:path*',
        destination: `${apiInternalUrl}/api/v1/:path*`,
      },
      // Same-origin Socket.IO proxy so httpOnly auth cookies reach the Nest gateway.
      {
        source: '/socket.io',
        destination: `${apiInternalUrl}/socket.io`,
      },
      {
        source: '/socket.io/:path*',
        destination: `${apiInternalUrl}/socket.io/:path*`,
      },
    ];
  },
};

export default withNextIntl(nextConfig);
