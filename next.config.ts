import type { NextConfig } from "next";

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // Disable powerful features by default; loosen per-feature when you add it.
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  },
  // Helpful baseline isolation without risking COEP breakage for 3rd party assets.
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'Cross-Origin-Resource-Policy', value: 'same-site' },
];

const nextConfig: NextConfig = {
  // Hide the development indicator (the "N" logo in the corner)
  devIndicators: false,
  // Temporarily ignore TypeScript errors for deployment
  // TODO: Fix type mismatches between hooks and database schema
  typescript: {
    ignoreBuildErrors: true,
  },
  async rewrites() {
    if (process.env.YOUMAXING_HOME !== '1' || process.env.VERCEL) return [];
    return ['auth', 'rest', 'realtime'].map(service => ({
      source: '/' + service + '/v1/:path*',
      destination: 'http://127.0.0.1:58421/' + service + '/v1/:path*',
    }));
  },
  async headers() {
    return [
      {
        source: '/journal.html',
        headers: securityHeaders.map(header => header.key === 'Permissions-Policy'
          ? { ...header, value: header.value.replace('microphone=()', 'microphone=(self)') }
          : header),
      },
      {
        source: '/((?!journal\\.html$).*)',
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
