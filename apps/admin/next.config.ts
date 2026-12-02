import type { NextConfig } from 'next';

const config: NextConfig = {
  // The shared packages ship TypeScript source.
  transpilePackages: ['@rahasya/tokens', '@rahasya/config', '@rahasya/crypto'],
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          // Google's sign-in button checks which site it is on, so the origin (never the path) is sent.
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
        ],
      },
    ];
  },
};

export default config;
